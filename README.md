# YatraBus

**Bus Ticket Booking & Admin Management Platform**

YatraBus is a full-stack intercity bus ticket booking platform where passengers can search buses across Indian cities, pick exact seats on an interactive seat map, book and manage tickets, and ask an AI trip assistant about live routes, fares, seats, and their own bookings — with a complete admin operations portal for managing routes, schedules, users, and bookings.

Built and maintained by **Yaasir Sheikh**.

## Table of Contents

- [Overview](#overview)
- [Core Features](#core-features)
- [User Roles](#user-roles)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
- [Booking & Seat-Locking Flow](#booking--seat-locking-flow)
- [Database Design](#database-design-key-collections)
- [Folder Structure](#folder-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Roadmap](#roadmap)
- [Disclaimer](#disclaimer)
- [About](#about)

## Overview

Booking an intercity bus ticket should be simple: find a bus on your route, pick the seat you actually want, and get a ticket you can manage — without double-booked seats, expired schedule lists, or support calls just to check a booking. YatraBus brings search, seat selection, booking, ticket management, and fleet administration into a single connected flow, backed entirely by live MongoDB data.

**In one sentence:** Search → pick seats → book → get e-ticket → manage or cancel.

## Core Features

### 1. Bus Search & Filters

- Search across 120+ Indian cities with autocomplete (`src/data/indianCities.ts`)
- Search is always for exactly one date: a 14-day chip strip (today → today + 13) plus a date picker up to today + 60 days
- Filter by bus type (AC / Non-AC / Sleeper), maximum fare, and departure time window; sort by departure time or lowest fare
- One combined card per bus showing the onward trip plus its reverse-direction return trip, with a "Select return seats" row
- Already-departed buses on today's search are shown greyed out with booking disabled; multi-day arrivals carry a "+N" badge and the arrival date

### 2. Seat Selection & Booking

- Interactive 2×2 seat map with labels `1A`–`nD` (`src/lib/seats.ts` is the single source of seat labels), window (A/D) vs aisle (B/C)
- Maximum 6 seats per booking, with per-passenger name, age, and gender validation on the server
- Per-date seat inventory: every trip date has its own `Schedule` document and `bookedSeats` list
- Atomic seat locking prevents double-booking; an instant printable e-ticket is generated after checkout

### 3. My Bookings & Cancellation

- Bookings are grouped into Upcoming / Past (Departed) / Cancelled tabs with count badges, using one shared IST departure rule
- Only the ticket owner can cancel a booking — admins cannot cancel tickets from the admin panel
- Cancellation is rejected once the trip has departed, and cancelling an already-cancelled booking is idempotent
- Cancelling releases the booked seats back into the trip's seat inventory immediately

### 4. AI Trip Assistant

- Floating chat assistant powered by Gemini through the Vercel AI SDK (`ai` v7 + `@ai-sdk/google`), with configurable model and thinking level
- Live tool calling against MongoDB: search buses, check seat availability, and fetch the signed-in user's own bookings
- Chat history is kept only in client memory — never persisted — and is reset whenever the signed-in account changes
- Timeouts, retries, output limits, and friendly error mapping keep a slow or failed model call from leaving a blank chat

### 5. Admin Panel

- Dashboard KPIs (users, blocked users, active schedules, revenue, upcoming/departed passengers) plus AI Operations Insights generated from aggregated MongoDB metrics, with a deterministic quick-summary fallback and a short-lived cache
- Permanent `RouteService` routes: one service = onward leg plus an optional return leg, with dated trips auto-generated for a rolling 60-day window (throttled sync on reads, no cron)
- Pause/resume a route without deleting trips or cancelling bookings; paused routes are hidden from public search and the AI tool
- Protected deletion for routes and trips: upcoming confirmed bookings block deletion unless forced, in which case those bookings are cancelled; past trips are kept as history
- User management (block/unblock, with live enforcement on every request) and a **read-only** bookings view — admins can inspect tickets but cannot cancel them

### 6. Authentication & Security

- HTTP-only JWT session cookies signed with `jose`, passwords hashed with `bcryptjs`
- The latest `user.status` (`active` / `blocked`) is verified from MongoDB on every protected request, so blocking takes effect immediately
- Blocked users are signed out and redirected to a dedicated blocked page
- Role guard on the `/admin` section; chat history identity is bound to the authenticated cookie user on the server

## User Roles

| Role  | Capabilities                                                                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------- |
| User  | Search buses, book/cancel own tickets, view e-tickets, use the AI trip assistant                                |
| Admin | Manage routes & schedules, pause/resume routes, block/unblock users, view all bookings (read-only), AI insights |

> A Travels (bus operator) role is planned — see the Roadmap.

## Tech Stack

**Frontend**

- Next.js 15 (App Router) + React 19
- TypeScript (strict mode; shared types in `src/types/index.ts`)
- Tailwind CSS v4
- lucide-react icons

**Backend**

- Next.js Route Handlers
- MongoDB + Mongoose 9
- `jose` — JWT signing/verification
- `bcryptjs` — password hashing
- `zod` — AI tool input schemas

**AI & External Services**

- Vercel AI SDK (`ai` v7, `@ai-sdk/google`, `@ai-sdk/react`)
- Google Gemini API — chat assistant with tool calling and admin insights; model is configurable via `GEMINI_MODEL` (default `gemini-3.5-flash-lite`, thinking level via `GEMINI_THINKING_LEVEL`)

## System Architecture

```
┌─────────────┐      ┌──────────────┐      ┌───────────────┐
│  Next.js    │◄────►│  Next.js API │◄────►│    MongoDB     │
│  (Client)   │      │   (Server)   │      │  (Mongoose)    │
└─────────────┘      └──────┬───────┘      └───────────────┘
                             │
                 ┌───────────┴───────────┐
                 │                       │
          ┌──────▼──────┐        ┌───────▼───────┐
          │  Gemini API │        │  AI Insights  │
          │ (chat +     │        │  (admin       │
          │  tool calls)│        │  dashboard)   │
          └─────────────┘        └───────────────┘
```

## Booking & Seat-Locking Flow

```
1. User selects a schedule (one dated trip) and picks seats on the 2×2 seat map
        │
        ▼
2. Server validates the user session, passenger details (max 6 seats),
   seat labels, and that the trip has not already departed (IST)
        │
        ▼
3. Atomic seat lock: findOneAndUpdate with bookedSeats $nin [requested seats]
   → pushes the seats only if none were just taken (409 otherwise)
        │
        ▼
4. Booking document is created (server-computed totalAmount from the fare)
        │
        ├── Success        → e-ticket generated for the user
        └── Any failure    → rollback: $pull the just-locked seats from the trip
```

**Safety principle:** seats can never be double-locked — the atomic `$nin` update only succeeds when every requested seat is still free — and the amount charged is always computed on the server from the trip fare, never trusted from the client.

## Database Design (Key Collections)

```
User            { name, email (unique), phone, password (hashed), role, status }
Bus             { busName, busNumber (unique), busType, totalSeats, amenities[] }
RouteService    { busId, busName, busNumber, busType, totalSeats, origin, destination,
                  departureTime, arrivalTime, arrivalDayOffset (0–5), duration, fare,
                  operatingDays[], return { enabled, departureTime, arrivalTime,
                  arrivalDayOffset, fare }, startDate, active }
Schedule        { busId, serviceId?, isReturnLeg, busName, busNumber, busType, origin,
                  destination, travelDate, departureTime, arrivalTime, arrivalDayOffset,
                  duration, fare, totalSeats, bookedSeats[], operatingDays[] }
Booking         { bookingRef (unique), userId, userName, userEmail, scheduleId, busName,
                  busNumber, origin, destination, travelDate, departureTime, arrivalTime,
                  arrivalDayOffset, passengers[] { name, age, gender, seatNumber },
                  totalAmount, status (confirmed | cancelled) }
```

A `RouteService` is permanent: `src/lib/service-sync.ts` tops up the next 60 days of dated `Schedule` documents for every active service on API reads (throttled to once every 10 minutes, plus right after a service is created/resumed — no cron job). A one-time migration converts pre-existing dated schedules into services, merging a same-bus reverse-direction pair into a single service's return leg.

## Folder Structure

```
src/
├── app/
│   ├── (auth)/                  # login, register, blocked pages
│   ├── (user)/                  # home, /buses search, /book/[scheduleId], /my-bookings
│   ├── admin/                   # dashboard, users, buses (routes), bookings (read-only)
│   ├── api/                     # auth, schedules, bookings, routes, admin, AI routes
│   ├── layout.tsx
│   └── globals.css
├── components/                  # Navbar, HomeClient, CityAutocomplete, SeatMap,
│                                # AiChatDrawer, TicketModal, ArrivalLabel,
│                                # BookingStatusChip, SwapCitiesButton
├── context/                     # AppStateContext (auth & schedule client state)
├── data/                        # indianCities.ts (120+ cities for autocomplete)
├── lib/                         # mongodb, auth-guard, ai-config, ai-error, date-ist,
│                                # schedule-query, schedule-generator, service-sync,
│                                # service-visibility, route-summary, trip-utils,
│                                # seats, serializers, client-api, search-field-styles
├── models/                      # User, Bus, RouteService, Schedule, Booking
└── types/                       # shared TypeScript interfaces (index.ts)
```

## Getting Started

```bash
# Clone the repo
git clone https://github.com/<your-username>/Yatra-Bus.git
cd Yatra-Bus

# Install dependencies
npm install

# Set up environment variables (see below)
cp .env.example .env.local

# Run the development server
npm run dev

# Production build + start
npm run build && npm start
```

### Creating the first admin

There is no pre-seeded data or default admin account:

1. Register a normal user account in the app at `/register`.
2. Promote that user with `mongosh` or MongoDB Compass:

   ```js
   db.users.updateOne({ email: "your@email.com" }, { $set: { role: "admin" } });
   ```

3. Log out and log back in to access `/admin`.

### MongoDB Atlas notes

- Ensure your current IP address (or `0.0.0.0/0` for development) is allowed in **Atlas Network Access (IP Allowlist)**.
- If your local network or ISP blocks DNS SRV lookups (`querySrv ECONNREFUSED` / `ENOTFOUND` on `mongodb+srv://`), switch `MONGODB_URI` in `.env.local` to the standard non-SRV connection string (`mongodb://...`) from MongoDB Atlas ("Connect" → "Drivers" → older Node.js driver string).

## Environment Variables

**.env.local**

```
# MongoDB connection string (local MongoDB or MongoDB Atlas)
MONGODB_URI=mongodb://127.0.0.1:27017/yatrabus

# Secret key for signing HTTP-only JWT session cookies.
# REQUIRED in production and must be at least 32 characters long.
JWT_SECRET=replace-with-a-secure-32-char-random-secret-key

# Google Gemini API key for Vercel AI SDK (@ai-sdk/google)
GOOGLE_GENERATIVE_AI_API_KEY=your-google-generative-ai-api-key

# Optional: override the default Gemini model (defaults to gemini-3.5-flash-lite)
# GEMINI_MODEL=gemini-3.5-flash-lite

# Optional: thinking level (defaults to low; validated per model)
# GEMINI_THINKING_LEVEL=low

# Optional: total AI chat timeout in ms (default 60000)
# AI_CHAT_TIMEOUT_MS=60000
```

## Roadmap

- [ ] Authentication & role-based access (User / Admin)
- [ ] Bus search with filters, date strip, and combined onward+return cards
- [ ] Interactive seat selection & booking with atomic seat locking
- [ ] My Bookings with phase tabs and owner-only cancellation
- [ ] AI Trip Assistant with live tool calling
- [ ] Admin panel (dashboard, users, bookings, AI insights)
- [ ] Permanent RouteService routes with rolling 60-day trip generation
- [ ] Travels (bus vendor) role + vendor panel
- [ ] Payments integration
- [ ] Email/SMS ticket delivery
- [ ] Commission & settlement for travels
- [ ] Order/refund tracking

## Disclaimer

YatraBus is built for **educational and demonstration purposes**. Payments are not integrated, and the platform must not be used for real ticketing without a proper security review, production hardening, and tested payment/refund handling.

## About

Built and maintained by **Yaasir Sheikh**

📸 Instagram: @beingyaasir
💻 GitHub: Yaasir-786
