import { NextRequest, NextResponse } from 'next/server';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { addDaysIST, getNowIST } from '@/lib/date-ist';
import { getGeminiModelName, googleProviderOptions } from '@/lib/ai-config';
import { mapGeminiError } from '@/lib/ai-error';
import BookingModel from '@/models/Booking';
import ScheduleModel from '@/models/Schedule';
import UserModel from '@/models/User';

interface RouteMetric {
  route: string;
  trips: number;
  upcoming: number;
  bookedSeats: number;
  totalSeats: number;
  occupancyPct: number;
  minFare: number;
  avgFare: number;
  maxFare: number;
  revenueINR: number;
  cancellations: number;
}

interface InsightMetrics {
  totals: {
    users: number;
    blockedUsers: number;
    schedules: number;
    confirmedBookings: number;
    cancelledBookings: number;
    revenueINR: number;
  };
  topRoutes: RouteMetric[];
  bottomRoutes: RouteMetric[];
  topCancellers: { name: string; cancelled: number }[];
}

interface CachedInsight {
  at: number;
  insights: string;
  metrics: InsightMetrics;
  aiUnavailable: boolean;
  aiError?: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, CachedInsight>();

function hashCode(value: string): string {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return hash.toString(36);
}

function buildQuickSummary(metrics: InsightMetrics): string {
  const t = metrics.totals;
  const top = metrics.topRoutes[0];
  const worst = metrics.bottomRoutes[0];
  const canceller = metrics.topCancellers[0];
  const cancelRate =
    t.confirmedBookings + t.cancelledBookings > 0
      ? Math.round((t.cancelledBookings / (t.confirmedBookings + t.cancelledBookings)) * 100)
      : 0;
  return [
    `• ${t.schedules} scheduled trips across ${metrics.topRoutes.length + metrics.bottomRoutes.length || 0} route entries; revenue is ₹${t.revenueINR.toLocaleString('en-IN')}.`,
    top
      ? `• ${top.route} leads with ${top.occupancyPct}% occupancy from ${top.trips} trips; fares ₹${top.minFare}-₹${top.maxFare}.`
      : '• No scheduled routes in the current 30-day window.',
    `• ${t.cancelledBookings} cancellations (${cancelRate}% of all tickets); ${canceller ? `${canceller.name} cancelled ${canceller.cancelled}` : 'no repeat cancellers'} tickets.`,
    worst
      ? `• ${worst.route} is weakest at ${worst.occupancyPct}% occupancy; consider off-peak pricing or fewer trips.`
      : '• Consider adding trips on under-served corridors.',
  ].join('\n');
}

async function buildMetrics(): Promise<InsightMetrics> {
  const now = getNowIST();
  const from = addDaysIST(now.date, -30);
  const to = addDaysIST(now.date, 30);

  const grouped = await ScheduleModel.aggregate<{
    _id: { origin: string; destination: string };
    trips: number;
    upcoming: number;
    bookedSeats: number;
    totalSeats: number;
    minFare: number;
    avgFare: number;
    maxFare: number;
  }>([
    { $match: { travelDate: { $gte: from, $lte: to } } },
    {
      $addFields: {
        booked: { $size: { $ifNull: ['$bookedSeats', []] } },
        seats: { $ifNull: ['$totalSeats', 1] },
        bookable: {
          $or: [
            { $eq: ['$travelDate', ''] },
            { $gt: ['$travelDate', now.date] },
            {
              $and: [
                { $eq: ['$travelDate', now.date] },
                { $gt: ['$departureTime', now.time] },
              ],
            },
          ],
        },
      },
    },
    {
      $group: {
        _id: { origin: '$origin', destination: '$destination' },
        trips: { $sum: 1 },
        upcoming: { $sum: { $cond: ['$bookable', 1, 0] } },
        bookedSeats: { $sum: '$booked' },
        totalSeats: { $sum: '$seats' },
        minFare: { $min: '$fare' },
        avgFare: { $avg: '$fare' },
        maxFare: { $max: '$fare' },
      },
    },
  ]);

  const bookingGroups = await BookingModel.aggregate<{
    _id: { origin: string; destination: string; status: string };
    count: number;
    revenue: number;
  }>([
    {
      $group: {
        _id: {
          origin: '$origin',
          destination: '$destination',
          status: '$status',
        },
        count: { $sum: 1 },
        revenue: { $sum: '$totalAmount' },
      },
    },
  ]);

  const topCancellers = await BookingModel.aggregate<{
    name: string;
    cancelled: number;
  }>([
    { $match: { status: 'cancelled' } },
    {
      $group: {
        _id: '$userId',
        name: { $first: '$userName' },
        cancelled: { $sum: 1 },
      },
    },
    { $sort: { cancelled: -1 } },
    { $limit: 5 },
    { $project: { _id: 0, name: 1, cancelled: 1 } },
  ]);

  const [users, blockedUsers, schedules, confirmedBookings, cancelledBookings, revenueRows] =
    await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments({ status: 'blocked' }),
      ScheduleModel.countDocuments(),
      BookingModel.countDocuments({ status: 'confirmed' }),
      BookingModel.countDocuments({ status: 'cancelled' }),
      BookingModel.aggregate<{ total: number }>([
        { $match: { status: 'confirmed' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
    ]);

  const revenueByRoute = new Map<string, { revenue: number; cancellations: number }>();
  for (const row of bookingGroups) {
    const key = `${row._id.origin}::${row._id.destination}`;
    const entry = revenueByRoute.get(key) ?? { revenue: 0, cancellations: 0 };
    if (row._id.status === 'confirmed') entry.revenue += row.revenue;
    else entry.cancellations += row.count;
    revenueByRoute.set(key, entry);
  }

  const routes: RouteMetric[] = grouped.map((row) => {
    const key = `${row._id.origin}::${row._id.destination}`;
    const booking = revenueByRoute.get(key);
    return {
      route: `${row._id.origin} -> ${row._id.destination}`,
      trips: row.trips,
      upcoming: row.upcoming,
      bookedSeats: row.bookedSeats,
      totalSeats: row.totalSeats,
      occupancyPct: Math.round((row.bookedSeats / Math.max(row.totalSeats, 1)) * 100),
      minFare: row.minFare,
      avgFare: Math.round(row.avgFare),
      maxFare: row.maxFare,
      revenueINR: booking?.revenue ?? 0,
      cancellations: booking?.cancellations ?? 0,
    };
  });

  // Deterministic ordering keeps the snapshot hash stable across identical calls.
  routes.sort((a, b) => a.route.localeCompare(b.route));
  const byOccupancy = [...routes].sort(
    (a, b) => b.occupancyPct - a.occupancyPct || a.route.localeCompare(b.route)
  );

  return {
    totals: {
      users,
      blockedUsers,
      schedules,
      confirmedBookings,
      cancelledBookings,
      revenueINR: revenueRows[0]?.total ?? 0,
    },
    topRoutes: byOccupancy.slice(0, 8),
    bottomRoutes: [...routes]
      .sort(
        (a, b) =>
          a.occupancyPct - b.occupancyPct || a.route.localeCompare(b.route)
      )
      .slice(0, 4),
    topCancellers,
  };
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    await connectDB();

    const metrics = await buildMetrics();
    const bypass = new URL(request.url).searchParams.get('refresh') === '1';
    const key = hashCode(JSON.stringify(metrics));
    const cached = cache.get(key);
    if (!bypass && cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return NextResponse.json({
        insights: cached.insights,
        metrics,
        aiUnavailable: cached.aiUnavailable,
        ...(cached.aiError ? { aiError: cached.aiError } : {}),
        cached: true,
      });
    }

    const snapshot = JSON.stringify(metrics);
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    if (!apiKey) {
      const result: CachedInsight = {
        at: Date.now(),
        insights: buildQuickSummary(metrics),
        metrics,
        aiUnavailable: true,
        aiError: 'GOOGLE_GENERATIVE_AI_API_KEY is not configured.',
      };
      cache.set(key, result);
      return NextResponse.json({ ...result, cached: false });
    }

    try {
      const google = createGoogleGenerativeAI({ apiKey });
      const { text } = await generateText({
        model: google(getGeminiModelName()),
        providerOptions: googleProviderOptions(),
        maxOutputTokens: 500,
        maxRetries: 1,
        timeout: { totalMs: 45000 },
        prompt: `You are an operations analyst. From the metrics below, output exactly 4 bullets, each maximum 25 words, using ₹ for money. Cover occupancy, revenue/cancellations, cancellation-risk users, and one pricing/schedule tip. No headings, no intro.\n\n${snapshot}`,
      });

      const result: CachedInsight = {
        at: Date.now(),
        insights: text.trim(),
        metrics,
        aiUnavailable: false,
      };
      cache.set(key, result);
      return NextResponse.json({ ...result, cached: false });
    } catch (aiError) {
      const mapped = mapGeminiError(aiError);
      const result: CachedInsight = {
        at: Date.now(),
        insights: buildQuickSummary(metrics),
        metrics,
        aiUnavailable: true,
        aiError: mapped.message,
      };
      cache.set(key, result);
      return NextResponse.json({ ...result, cached: false });
    }
  } catch (error) {
    return handleApiError(error);
  }
}
