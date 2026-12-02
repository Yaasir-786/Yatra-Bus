'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bus,
  Calendar,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Zap,
} from 'lucide-react';
import CityAutocomplete from '@/components/CityAutocomplete';
import SwapCitiesButton from '@/components/SwapCitiesButton';
import { parseApiResponse } from '@/lib/client-api';
import {
  SEARCH_BUTTON_CLASS,
  SEARCH_INPUT_CLASS,
  SEARCH_LABEL_CLASS,
} from '@/lib/search-field-styles';
import { getTodayIST } from '@/lib/date-ist';
import { useAppState } from '@/context/AppStateContext';
import { PopularRoute, Schedule } from '@/types';

export default function HomeClient({
  initialSchedules,
  initialRoutes,
}: {
  initialSchedules: Schedule[];
  initialRoutes: PopularRoute[];
}) {
  const router = useRouter();
  const { schedules: contextSchedules, schedulesLoading } = useAppState();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [routes, setRoutes] = useState<PopularRoute[]>(initialRoutes);

  useEffect(() => {
    setTravelDate(getTodayIST());
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadRoutes = async () => {
      try {
        const res = await fetch('/api/routes', { cache: 'no-store' });
        const { ok, data } = await parseApiResponse<{ routes: PopularRoute[] }>(
          res
        );
        if (ok && !cancelled && Array.isArray(data.routes)) {
          setRoutes(data.routes.slice(0, 12));
        }
      } catch {
        // Keep the server-rendered routes when the refresh fails.
      }
    };
    void loadRoutes();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeSchedules =
    contextSchedules.length > 0 ? contextSchedules : initialSchedules;

  const uniqueBusCount = useMemo(
    () => new Set(activeSchedules.map((s) => s.busId)).size,
    [activeSchedules]
  );

  const handleSwapCities = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (origin) params.set('origin', origin);
    if (destination) params.set('destination', destination);
    // A bus search is always for exactly one date (today by default).
    params.set('date', travelDate || getTodayIST());
    router.push(`/buses?${params.toString()}`);
  };

  const openAiDrawer = () => {
    window.dispatchEvent(new Event('open-ai-assistant'));
  };

  return (
    <div className="pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3FC] px-3.5 py-1 text-xs font-semibold text-[#0B6FD0]">
              <Zap className="h-3.5 w-3.5" />
              {schedulesLoading && activeSchedules.length === 0
                ? 'Loading live MongoDB schedules...'
                : activeSchedules.length > 0
                ? `${activeSchedules.length} Live Schedules Across ${uniqueBusCount} Verified Buses`
                : 'Pan-India Intercity Bus Booking'}
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl">
              Book Intercity Bus Tickets Across India
            </h1>
            <p className="mt-3 text-base text-[#64748B] sm:text-lg">
              Choose your preferred seat on an interactive 2×2 map, get instant
              E-Tickets, and travel seamlessly with trusted operators.
            </p>
          </div>

          {/* Search Card */}
          <form
            onSubmit={handleSearch}
            className="mt-8 rounded-[20px] border border-[#E8EDF5] bg-white p-5 text-[#0F172A] shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:p-6"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <CityAutocomplete
                  id="home-origin"
                  label="From"
                  value={origin}
                  onChange={setOrigin}
                  placeholder="Origin city..."
                  iconColor="text-[#0B6FD0]"
                />
              </div>

              <div className="flex justify-center md:col-span-1">
                <SwapCitiesButton
                  onSwap={handleSwapCities}
                  disabled={!origin && !destination}
                />
              </div>

              <div className="md:col-span-4">
                <CityAutocomplete
                  id="home-destination"
                  label="To"
                  value={destination}
                  onChange={setDestination}
                  placeholder="Destination city..."
                  iconColor="text-[#DC2626]"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="home-date" className={SEARCH_LABEL_CLASS}>
                  Journey Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="home-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className={`${SEARCH_INPUT_CLASS} pl-9 pr-3`}
                  />
                </div>
              </div>

              <div className="md:col-span-1">
                <button
                  type="submit"
                  className={`${SEARCH_BUTTON_CLASS} w-full`}
                >
                  <Search className="h-4 w-4" />
                  Search
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EDF5] pt-3.5 text-xs text-[#64748B]">
              <span>
                Search any Indian city above or{' '}
                <Link
                  href="/buses"
                  className="font-semibold text-[#0B6FD0] hover:underline"
                >
                  browse all available schedules
                </Link>
                .
              </span>
              <button
                type="button"
                onClick={openAiDrawer}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3FC] px-3.5 py-1.5 font-semibold text-[#0B6FD0] transition-colors hover:bg-[#D6E9FA]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask AI Trip Assistant
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Popular Routes */}
      <section className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
              Popular Bus Routes
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Live corridors loaded from MongoDB with AC, Non-AC, and Sleeper
              options
            </p>
          </div>
          <Link
            href="/buses"
            className="text-sm font-semibold text-[#0B6FD0] hover:text-[#095BAD]"
          >
            View all buses →
          </Link>
        </div>

        {routes.length === 0 ? (
          <div className="mt-6 rounded-[20px] border border-dashed border-[#CBD5E1] bg-white p-10 text-center">
            <Bus className="mx-auto h-9 w-9 text-[#94A3B8]" />
            <h3 className="mt-3 text-base font-bold text-[#0F172A]">
              No routes available yet
            </h3>
            <p className="mt-1 text-sm text-[#64748B]">
              Schedules created by an administrator will appear here
              automatically.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {routes.map((route) => (
              <Link
                key={`${route.origin}-${route.destination}`}
                href={`/buses?origin=${encodeURIComponent(
                  route.origin
                )}&destination=${encodeURIComponent(
                  route.destination
                )}&date=${travelDate || getTodayIST()}`}
                className="group rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition-all hover:-translate-y-0.5 hover:border-[#BBD9F5]"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#EAF3FC] px-3 py-1 text-xs font-semibold text-[#0B6FD0]">
                    {route.duration}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#94A3B8] transition-transform group-hover:translate-x-1 group-hover:text-[#0B6FD0]" />
                </div>

                <div className="mt-4 flex items-center gap-2 text-base font-bold text-[#0F172A]">
                  <span>{route.origin}</span>
                  <span className="text-[#94A3B8]">→</span>
                  <span>{route.destination}</span>
                </div>

                <div className="mt-3 flex items-baseline justify-between border-t border-[#E8EDF5] pt-3">
                  <span className="text-xs text-[#94A3B8]">Starting from</span>
                  <span className="text-lg font-extrabold text-[#0B6FD0]">
                    ₹{route.startingFare}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Feature Highlights + AI Banner */}
      <section className="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#0B6FD0]">
              <Ticket className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#0F172A]">
              Atomic 2×2 Seat Locking
            </h3>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Pick exact window or aisle seats backed by atomic MongoDB updates
              to prevent double-bookings.
            </p>
          </div>

          <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3FC] text-[#0B6FD0]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-[#0F172A]">
              Instant E-Tickets &amp; Easy Cancel
            </h3>
            <p className="mt-1.5 text-sm text-[#64748B]">
              View printable E-Tickets immediately after checkout and cancel
              anytime to release your seats in MongoDB.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-[20px] border border-[#BBD9F5] bg-[#EAF3FC]/75 p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B6FD0] text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-[#0F172A]">
                AI Trip Assistant
              </h3>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Ask Gemini with live MongoDB tool calling to compare fares,
                sleeper coaches, and open window seats.
              </p>
            </div>
            <button
              type="button"
              onClick={openAiDrawer}
              className="mt-4 inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-full bg-[#0B6FD0] px-5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(11,111,208,0.22)] hover:bg-[#095BAD]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Trip Assistant
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
