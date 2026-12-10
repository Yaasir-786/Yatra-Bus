# AGENTS.md — Bus Ticket Booking & Admin Management System

## Project Overview

A full-stack Bus Ticket Booking web application built with **Next.js 15 (App Router)**, **TypeScript**, and **Tailwind CSS v4**.

- **User Portal:** Search buses, view interactive seat maps, book/cancel tickets, and use an AI Trip Assistant.
- **Admin Panel (`/admin`):** Manage buses/schedules, view tickets (read-only — admins cannot cancel tickets; only the ticket owner can), and **block/unblock users**.

## Tech Stack & Conventions

- **Framework:** Next.js 15+ (App Router, `src/` directory)
- **Language:** TypeScript (strict mode; all shared interfaces live in `src/types/index.ts`)
- **Styling:** Tailwind CSS only (clean, minimal utility classes; no external heavy UI component libraries unless specified; use `lucide-react` for icons)
- **AI Layer:** Vercel AI SDK (`ai` v7, `@ai-sdk/google`, `@ai-sdk/react`) via `/api/ai/chat` and `/api/ai/admin-insights`
- **Database:** MongoDB with Mongoose (`src/lib/mongodb.ts`, `src/models/*`)

## Strict Architecture Rules

1. **Zero Mock Fallback:** All users, buses, schedules, and bookings must come exclusively from MongoDB via Mongoose (`src/lib/mongodb.ts` and `src/models/*`). Never include mock data, fallback corridors, or seed routes.
2. **Environment Variables:** Use `MONGODB_URI`, `GOOGLE_GENERATIVE_AI_API_KEY`, `JWT_SECRET` (32+ chars required in production), and optional `GEMINI_MODEL`, `GEMINI_THINKING_LEVEL` (`low` default; validated per model in `src/lib/ai-config.ts`), `AI_CHAT_TIMEOUT_MS` (chat total timeout, default 60000).
3. **Persistent Auth & Live Block:** Login, register, logout, and session restore hit `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, and `/api/auth/me` backed by MongoDB and HTTP-only JWT cookies. Always verify latest `user.status` from MongoDB (`active` vs `blocked`).
4. **Permanent Routes & Per-Date Seat Inventory:**
   - A `RouteService` (`src/models/RouteService.ts`) is permanent: bus/route/times/fare/operating days plus an optional return leg. `POST /api/admin/buses` creates the service and generates dated `Schedule` docs (`travelDate: YYYY-MM-DD`) for `[max(today IST, startDate) .. today + 60)`; `src/lib/service-sync.ts` tops up active services (throttled 10 min, forced after creation) and runs a one-time idempotent migration of legacy schedules (reverse-direction pairs merged into one service). No seed data, no `startDate`/`daysAhead` required in the admin form (optional "First run date" only).
   - Unique index stays on `{ busId, origin, destination, travelDate, departureTime }`; `Schedule` also carries `serviceId` (indexed), `isReturnLeg`, `arrivalDayOffset`. `src/lib/schedule-generator.ts` is the only date-generation loop; pure helpers stay in client-safe `src/lib/trip-utils.ts` (never Mongoose in client code).
   - Seat labels (`1A`..`nD`) are defined in one place: `src/lib/seats.ts` (`buildAllSeatLabels`), shared by `SeatMap.tsx`, `POST /api/bookings`, and `/api/ai/chat`.
   - Multi-day trips use `arrivalDayOffset` (0–5); duration is recomputed server-side as `offset*24h + (arrival - departure)` and displayed with `+N` badges.
   - Schedule search filters are built in one place: `src/lib/schedule-query.ts` (`buildScheduleQuery`, with `includeDeparted` for today's searches), shared by `GET /api/schedules`, `/api/schedules/search`, and `/api/ai/chat` `searchBusesTool` (escaping all regex inputs). The AI tool and `/api/routes` always exclude departed trips. `/buses` ALWAYS searches exactly one date: missing/past `date` defaults to today IST, a 14-day chip strip plus a date picker (min today, max today+60) changes it via `router.replace`, and the combined result (`{trip, returnTrip?}`) is shown upcoming-first then greyed departed — never grouped across dates.
5. **Pan-India Cities Dataset:** Search inputs and admin route selectors use `src/data/indianCities.ts` with `CityAutocomplete.tsx`.
6. **Auto Return-Trip Schedule:** When an admin creates schedules (`POST /api/admin/buses`) with "Also create return trip" enabled (default `true`), the backend generates the reverse dated schedules (`destination -> origin`) automatically.
7. **AI Model & Chat Stability:** `/api/ai/chat` and `/api/ai/admin-insights` use `@ai-sdk/google` with `getGeminiModelName()` / `getThinkingLevel()` / `googleProviderOptions()` from `src/lib/ai-config.ts` (default `gemini-3.5-flash-lite`, thinking `low`, benchmarked fastest with working tool calls), `convertToModelMessages` (last 10 messages), `stepCountIs(4)` for chat, the AI SDK `timeout` option (`totalMs` 60000 / `stepMs` 30000 / `chunkMs` 20000; insights 45000), and clean error mapping via `src/lib/ai-error.ts`. Chat history is never persisted; `AiChatDrawer` is keyed by the current user id and remounted on the `ai-chat-reset` event from auth handlers (`src/lib/ai-chat-events.ts`), and the server drops client history when the body `userId` differs from the auth-cookie identity.
8. **Booking Phases (single source of truth):** `src/lib/trip-utils.ts` (`getBookingPhase`, `isTripDeparted`) decides `upcoming` / `departed` / `cancelled` from travelDate + departureTime in IST for every booking surface. Serialized bookings carry `phase`, `passengerCount`, `departureAt`. Only the ticket owner can cancel a booking (`PATCH /api/bookings/[id]/cancel` rejects everyone else, including admins, with 403); admins can view bookings but cannot cancel tickets from the admin screen. Cancelling a departed confirmed booking is rejected (400); cancelled bookings stay idempotent. Admin/My Bookings UIs use phase tabs with server-side counts; pause a RouteService with `PATCH /api/admin/services/[id] { active }` — paused services are skipped by sync and excluded from public search, `/api/routes` and the AI tool (via `src/lib/service-visibility.ts`) without deleting trips or cancelling bookings.
9. **Performance & Instant Navigation:**
   - MongoDB indexes on `Schedule` (`{ origin: 1, destination: 1, travelDate: 1 }` and unique `{ busId, origin, destination, travelDate, departureTime }`).
   - Do not block the public app shell (`/`, `/buses`) on auth checks; fetch `/api/auth/me` non-blockingly.

## Directory Structure

```text
src/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (auth)/register/page.tsx
│   ├── (auth)/blocked/page.tsx
│   ├── (user)/page.tsx                    # Server-rendered initial schedules + HomeClient
│   ├── (user)/buses/page.tsx              # Filtered search results
│   ├── (user)/book/[scheduleId]/page.tsx  # Interactive seat map + passenger checkout
│   ├── (user)/my-bookings/page.tsx        # User tickets + cancel action
│   ├── admin/
│   │   ├── layout.tsx                     # Admin sidebar + role guard
│   │   ├── page.tsx                       # Dashboard metrics + AI insights
│   │   ├── users/page.tsx                 # User table + Block/Unblock toggle
│   │   ├── buses/page.tsx                 # Permanent routes + per-date trips + delete guard
│   │   └── bookings/page.tsx              # All tickets (read-only; admins cannot cancel)
│   └── api/                               # Auth, Schedules, Bookings, Admin, AI routes
├── components/
│   ├── Navbar.tsx
│   ├── HomeClient.tsx
│   ├── CityAutocomplete.tsx
│   ├── SeatMap.tsx
│   ├── AiChatDrawer.tsx
│   └── TicketModal.tsx
├── context/
│   └── AppStateContext.tsx                # Auth & schedule client state backed by APIs
├── data/
│   └── indianCities.ts                    # 120+ Indian cities for autocomplete
├── lib/
│   ├── mongodb.ts                         # Cached Mongoose connection with SRV fallback
│   ├── auth-guard.ts                      # JWT cookie auth + Mongoose error mapping
│   ├── ai-config.ts                       # Gemini model/thinking/timeout config
│   ├── ai-error.ts                        # 401/404/429/timeout error mapping
│   ├── date-ist.ts                        # Asia/Kolkata date/time helpers
│   ├── schedule-query.ts                  # Shared MongoDB schedule filter builder (incl. includeDeparted)
│   ├── schedule-generator.ts              # Per-date trip generation for a RouteService
│   ├── service-sync.ts                    # Throttled 60-day top-up + one-time legacy migration
│   ├── route-summary.ts                   # Bookable route aggregation for /api/routes
│   ├── trip-utils.ts                      # Client-safe pure duration/date helpers
│   ├── seats.ts                           # Single source of truth for 2x2 seat labels
│   ├── serializers.ts
│   └── client-api.ts
├── models/                                # Mongoose schemas (User, Bus, RouteService, Schedule, Booking)
└── types/
    └── index.ts                           # Shared TypeScript interfaces
```
