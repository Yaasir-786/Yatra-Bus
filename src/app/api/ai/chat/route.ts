import { NextRequest, NextResponse } from 'next/server';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  tool,
  UIMessage,
  UIMessageChunk,
} from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { getOptionalUser, handleApiError } from '@/lib/auth-guard';
import {
  getChatTimeoutMs,
  getGeminiModelName,
  googleProviderOptions,
} from '@/lib/ai-config';
import { mapGeminiError } from '@/lib/ai-error';
import { buildAllSeatLabels } from '@/lib/seats';
import { buildScheduleQuery } from '@/lib/schedule-query';
import { getPausedServiceIds } from '@/lib/service-visibility';
import ScheduleModel from '@/models/Schedule';
import BookingModel from '@/models/Booking';

const MODEL = getGeminiModelName();
const TOTAL_TIMEOUT_MS = getChatTimeoutMs();

function devLog(step: number, elapsedMs: number, tools: string, usage: unknown) {
  if (process.env.NODE_ENV !== 'development') return;
  console.log(
    `[ai-chat] step=${step} elapsed=${elapsedMs}ms tools=${tools || '-'} usage=${JSON.stringify(usage)}`
  );
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'GOOGLE_GENERATIVE_AI_API_KEY is not configured in environment variables.',
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      messages?: UIMessage[];
      userId?: string | null;
    };
    const uiMessages = Array.isArray(body.messages) ? body.messages : [];

    if (uiMessages.length === 0) {
      return NextResponse.json(
        { error: 'No messages provided.' },
        { status: 400 }
      );
    }

    await connectDB();
    const currentUser = await getOptionalUser();

    if (currentUser?.status === 'blocked') {
      return NextResponse.json(
        { error: 'Account blocked', code: 'USER_BLOCKED' },
        { status: 403 }
      );
    }

    // A different authenticated identity must never see or send an earlier
    // account's history: keep only the latest user message in that case.
    const cookieUserId = currentUser?._id?.toString() ?? null;
    if (body.userId !== cookieUserId) {
      const lastUserMessage = [...uiMessages]
        .reverse()
        .find((message) => message.role === 'user');
      uiMessages.length = 0;
      if (lastUserMessage) uiMessages.push(lastUserMessage);
      if (process.env.NODE_ENV === 'development') {
        console.log('[ai-chat] history dropped: client user id != cookie user id');
      }
    }

    const google = createGoogleGenerativeAI({ apiKey });
    const startedAt = Date.now();

    // Only the latest 10 messages keep prompts small and fast.
    const modelMessages = await convertToModelMessages(uiMessages.slice(-10));

    const result = streamText({
      model: google(MODEL),
      providerOptions: googleProviderOptions(),
      system: `You are the YatraBus Trip Assistant. Use tools for live bus, seat and booking data. Always answer in text: summarize tool results, include /book/<scheduleId> links, fares in Rs (₹), departure/arrival times and available seat counts. Be concise and accurate; never answer about live data without a tool call.`,
      messages: modelMessages,
      maxRetries: 1,
      maxOutputTokens: 700,
      stopWhen: stepCountIs(4),
      timeout: {
        totalMs: TOTAL_TIMEOUT_MS,
        stepMs: 30000,
        chunkMs: 20000,
      },
      onStepFinish: (event) => {
        const typed = event as {
          stepNumber?: number;
          staticToolCalls?: { toolName: string }[];
          usage?: {
            inputTokens?: number;
            outputTokens?: number;
            reasoningTokens?: number;
          };
        };
        devLog(
          typed.stepNumber ?? 0,
          Date.now() - startedAt,
          (typed.staticToolCalls ?? []).map((t) => t.toolName).join(','),
          typed.usage
        );
      },
      onFinish: (event) => {
        const typed = event as {
          totalUsage?: {
            inputTokens?: number;
            outputTokens?: number;
            reasoningTokens?: number;
          };
        };
        devLog(
          -1,
          Date.now() - startedAt,
          'finish',
          typed.totalUsage ?? { totalMs: Date.now() - startedAt }
        );
      },
      tools: {
        searchBusesTool: tool({
          description:
            'Search live bookable buses by origin, destination, date, bus type or max fare.',
          inputSchema: z.object({
            origin: z.string().optional(),
            destination: z.string().optional(),
            travelDate: z.string().optional(),
            busType: z.enum(['AC', 'Non-AC', 'Sleeper']).optional(),
            maxFare: z.number().optional(),
          }),
          execute: async ({ origin, destination, travelDate, busType, maxFare }) => {
            const docs = await ScheduleModel.find(
              buildScheduleQuery({
                origin,
                destination,
                travelDate,
                busType,
                maxFare,
                pausedServiceIds: await getPausedServiceIds(),
              })
            )
              .sort({ fare: 1, travelDate: 1 })
              .limit(5)
              .select(
                '_id busName busNumber busType origin destination travelDate departureTime arrivalTime arrivalDayOffset fare totalSeats bookedSeats'
              )
              .lean();

            return docs.map((s) => ({
              scheduleId: s._id.toString(),
              bookingPath: `/book/${s._id.toString()}`,
              bus: s.busName,
              route: `${s.origin} -> ${s.destination}`,
              date: s.travelDate,
              times: `${s.departureTime}-${s.arrivalTime}${
                (s.arrivalDayOffset ?? 0) > 0 ? ` (+${s.arrivalDayOffset})` : ''
              }`,
              fare: s.fare,
              seats: Math.max(s.totalSeats - (s.bookedSeats?.length ?? 0), 0),
            }));
          },
        }),
        checkSeatAvailabilityTool: tool({
          description: 'Check live open/booked seats for a scheduleId.',
          inputSchema: z.object({ scheduleId: z.string() }),
          execute: async ({ scheduleId }) => {
            if (!mongoose.Types.ObjectId.isValid(scheduleId)) {
              return { error: 'Invalid scheduleId format.' };
            }
            const schedule = await ScheduleModel.findById(scheduleId).lean();
            if (!schedule) return { error: 'Schedule not found.' };

            const bookedSet = new Set(schedule.bookedSeats ?? []);
            const openSeats = buildAllSeatLabels(schedule.totalSeats).filter(
              (seat) => !bookedSet.has(seat)
            );
            return {
              scheduleId: schedule._id.toString(),
              bookingPath: `/book/${schedule._id.toString()}`,
              route: `${schedule.origin} -> ${schedule.destination}`,
              date: schedule.travelDate,
              departure: schedule.departureTime,
              fare: schedule.fare,
              booked: bookedSet.size,
              open: openSeats.length,
              window: openSeats.filter((s) => s.endsWith('A') || s.endsWith('D')),
              aisle: openSeats.filter((s) => s.endsWith('B') || s.endsWith('C')),
            };
          },
        }),
        getMyBookingsTool: tool({
          description: 'Fetch the signed-in user bookings (confirmed and cancelled).',
          inputSchema: z.object({}),
          execute: async () => {
            if (!currentUser) {
              return {
                authenticated: false,
                message: 'User is not logged in. Ask them to sign in at /login.',
              };
            }
            const bookings = await BookingModel.find({ userId: currentUser._id })
              .sort({ createdAt: -1 })
              .limit(5)
              .select(
                'bookingRef origin destination travelDate departureTime busName passengers totalAmount status'
              )
              .lean();

            return {
              authenticated: true,
              userName: currentUser.name,
              bookings: bookings.map((b) => ({
                ref: b.bookingRef,
                route: `${b.origin} -> ${b.destination}`,
                date: b.travelDate,
                departure: b.departureTime,
                bus: b.busName,
                seats: b.passengers.map((p) => p.seatNumber),
                amount: b.totalAmount,
                status: b.status,
              })),
            };
          },
        }),
      },
    });

    // Convert SDK abort chunks (e.g. SDK timeout) into a real error chunk so
    // the client always gets a visible, friendly error instead of a blank reply.
    const uiStream = result.toUIMessageStream({
      onError: (err) => mapGeminiError(err).message,
    });
    const errorAwareStream = new ReadableStream<UIMessageChunk>({
      async start(controller) {
        for await (const chunk of uiStream) {
          if (chunk.type === 'abort') {
            const reason = chunk.reason ?? '';
            controller.enqueue({
              type: 'error',
              errorText: reason.toLowerCase().includes('timeout')
                ? 'The AI took too long to respond. Please try again.'
                : mapGeminiError(reason).message,
            });
          } else {
            controller.enqueue(chunk);
          }
        }
        controller.close();
      },
    });

    return createUIMessageStreamResponse({ stream: errorAwareStream });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      String((error as { name?: unknown }).name).includes('Mongo')
    ) {
      return handleApiError(error);
    }
    const mapped = mapGeminiError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
