# YatraBus — Bus Ticket Booking & Admin Management System

A full-stack intercity bus ticket booking platform and admin operations portal built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **MongoDB + Mongoose**, and **Vercel AI SDK (`@ai-sdk/google`)**.

## Features

- **User Portal:**
  - Search buses across 120+ Indian cities with autocomplete and date/fare/type/time-window filters.
  - One combined card per bus: onward trip plus its reverse-direction return row (`Select return seats`).
  - Same-day searches show already-departed buses greyed out with a disabled booking button.
  - Multi-day arrivals (`+1` … `+5` days, e.g. `45h 30m`) shown with a badge and arrival date.
  - Per-date seat inventory with interactive 2×2 seat map (`1A`–`nD`) and atomic MongoDB seat locking.
  - Instant E-Tickets, booking history (`/my-bookings`), and idempotent ticket cancellation.
  - Floating **AI Trip Assistant** (`/api/ai/chat`) with live MongoDB tool calling.
- **Authentication & Security:**
  - HTTP-only JWT session cookies (`jose`) + `bcryptjs` password hashing.
  - Live `user.status` (`active` / `blocked`) enforcement on every protected request.
- **Admin Panel (`/admin`):**
  - Dashboard KPIs (active future/today schedules, users, revenue) and **AI Operations Insights**.
  - **Permanent RouteService**: one route = onward + optional return leg; dated trips are auto-topped-up to a rolling **60-day** window (throttled sync on API reads, no cron). Routes never expire until deleted.
  - Legacy dated schedules are migrated once into services (reverse-direction pairs merged into one service) on first app start.
  - Route deletion checks upcoming confirmed bookings and offers `?force=true` to cancel them; past trips stay as history.
  - Pause / Resume a route without deleting trips or cancelling bookings: paused routes are skipped by auto-renewal and hidden from public search, `/api/routes` and the AI tool; existing bookings stay valid.
  - Protected trip deletion (blocks deleting trips with confirmed bookings unless `?force=true`).
  - Bookings use one shared IST phase rule (Upcoming / Departed / Cancelled) in admin and user lists; a confirmed booking cannot be cancelled after departure.
  - User management (block/unblock users) and booking management.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your values:
   - `MONGODB_URI` — MongoDB connection string
   - `JWT_SECRET` — Random secret string (must be **32+ characters** in production)
   - `GOOGLE_GENERATIVE_AI_API_KEY` — Google Gemini API key
   - `GEMINI_MODEL` *(optional)* — Override default Gemini model (`gemini-3.5-flash-lite`, benchmarked fastest with working tool calls)
   - `GEMINI_THINKING_LEVEL` *(optional)* — `low` by default; `gemini-3.8-flash` supports `low|medium|high`, `gemini-3.5-flash-lite` supports `minimal|low|medium|high` (invalid values fall back to `low`)
   - `AI_CHAT_TIMEOUT_MS` *(optional)* — Total AI chat timeout in ms (default `60000`; useful for tests)

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Production build:**
   ```bash
   npm run build
   npm start
   ```

## MongoDB Atlas Notes

- Ensure your current IP address (or `0.0.0.0/0` for development) is allowed in **Atlas Network Access (IP Allowlist)**.
- If your local network or ISP blocks DNS SRV lookups (`querySrv ECONNREFUSED` / `ENOTFOUND` on `mongodb+srv://`), switch `MONGODB_URI` in `.env.local` to the **standard non-SRV connection string** (`mongodb://...`) from MongoDB Atlas ("Connect" -> "Drivers" -> older Node.js driver string).

## Creating the First Admin Account

There is no pre-seeded data or default admin account. To create your first administrator:

1. Register a normal user account in the app at `/register`.
2. Connect to your MongoDB database using `mongosh` or **MongoDB Compass** and promote that user:
   ```js
   db.users.updateOne(
     { email: "your@email.com" },
     { $set: { role: "admin" } }
   )
   ```
3. Log out and log back in to access `/admin`.
