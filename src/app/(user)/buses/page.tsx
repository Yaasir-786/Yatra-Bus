'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  Clock,
  Filter,
  Loader2,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import ArrivalLabel from '@/components/ArrivalLabel';
import CityAutocomplete from '@/components/CityAutocomplete';
import SwapCitiesButton from '@/components/SwapCitiesButton';
import { parseApiResponse } from '@/lib/client-api';
import {
  SEARCH_INPUT_CLASS,
  SEARCH_LABEL_CLASS,
} from '@/lib/search-field-styles';
import { addDaysIST, getTodayIST } from '@/lib/date-ist';
import {
  formatDateLabel,
  normalizeSearchDate,
  searchDateOptions,
} from '@/lib/trip-utils';
import { Bus, BusType, SearchResult } from '@/types';

type DepartureWindow = 'all' | 'morning' | 'afternoon' | 'night';
type SortBy = 'departure' | 'fare';

function BusesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const today = useMemo(() => getTodayIST(), []);
  const maxDate = useMemo(() => addDaysIST(today, 60), [today]);
  const dateOptions = useMemo(() => searchDateOptions(today), [today]);

  const [originFilter, setOriginFilter] = useState(
    searchParams.get('origin') ?? ''
  );
  const [destinationFilter, setDestinationFilter] = useState(
    searchParams.get('destination') ?? ''
  );
  const [dateFilter, setDateFilter] = useState(() =>
    normalizeSearchDate(searchParams.get('date'), today)
  );
  const [selectedTypes, setSelectedTypes] = useState<BusType[]>([]);
  const [maxFare, setMaxFare] = useState<number | null>(null);
  const [departureWindow, setDepartureWindow] =
    useState<DepartureWindow>('all');
  const [sortBy, setSortBy] = useState<SortBy>('departure');

  const [results, setResults] = useState<SearchResult[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextDates, setNextDates] = useState<string[]>([]);
  const [datesLoading, setDatesLoading] = useState(false);

  // Keep the single selected date in the URL so refresh/back works.
  useEffect(() => {
    const current = searchParams.get('date');
    if (current === dateFilter) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('date', dateFilter);
    if (originFilter) params.set('origin', originFilter);
    else params.delete('origin');
    if (destinationFilter) params.set('destination', destinationFilter);
    else params.delete('destination');
    router.replace(`/buses?${params.toString()}`, { scroll: false });
  }, [dateFilter, originFilter, destinationFilter, router, searchParams]);

  const changeDate = useCallback(
    (date: string) => {
      const next = normalizeSearchDate(date, today);
      setDateFilter(next);
    },
    [today]
  );

  const handleSwapCities = useCallback(() => {
    setOriginFilter(destinationFilter);
    setDestinationFilter(originFilter);
  }, [originFilter, destinationFilter]);

  const highestFare = useMemo(() => {
    const fares = results.map((r) => r.trip.fare);
    return fares.length ? Math.max(...fares, 500) : 2000;
  }, [results]);
  const effectiveMaxFare = maxFare ?? highestFare;

  const fetchResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (originFilter) params.set('origin', originFilter);
      if (destinationFilter) params.set('destination', destinationFilter);
      params.set('travelDate', dateFilter);

      const res = await fetch(`/api/schedules/search?${params.toString()}`, {
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<{
        results: SearchResult[];
        buses: Bus[];
        travelDate: string;
      }>(res);
      if (!ok) {
        setError(data.error ?? 'Failed to load schedules from MongoDB.');
        return;
      }
      setResults(data.results ?? []);
      setBuses(data.buses ?? []);
      if (data.travelDate && data.travelDate !== dateFilter) {
        setDateFilter(data.travelDate);
      }
    } catch {
      setError('Network error while loading schedules.');
    } finally {
      setLoading(false);
    }
  }, [originFilter, destinationFilter, dateFilter]);

  useEffect(() => {
    void fetchResults();
  }, [fetchResults]);

  const busMap = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);

  const toggleBusType = (type: BusType) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const resetFilters = () => {
    setOriginFilter('');
    setDestinationFilter('');
    setSelectedTypes([]);
    setMaxFare(null);
    setDepartureWindow('all');
    setSortBy('departure');
    changeDate(today);
  };

  const filteredResults = useMemo(() => {
    const list = results.filter(({ trip }) => {
      if (selectedTypes.length > 0 && !selectedTypes.includes(trip.busType)) {
        return false;
      }
      if (trip.fare > effectiveMaxFare) return false;
      if (departureWindow !== 'all') {
        const hour = Number.parseInt(trip.departureTime.split(':')[0], 10);
        if (departureWindow === 'morning' && !(hour >= 6 && hour < 12)) return false;
        if (departureWindow === 'afternoon' && !(hour >= 12 && hour < 18)) return false;
        if (departureWindow === 'night' && !(hour >= 18 || hour < 6)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      const departedDiff =
        Number(Boolean(a.trip.departed)) - Number(Boolean(b.trip.departed));
      if (departedDiff !== 0) return departedDiff;
      if (sortBy === 'fare') return a.trip.fare - b.trip.fare;
      return a.trip.departureTime.localeCompare(b.trip.departureTime);
    });
  }, [results, selectedTypes, effectiveMaxFare, departureWindow, sortBy]);

  const upcoming = filteredResults.filter((r) => !r.trip.departed);
  const departed = filteredResults.filter((r) => r.trip.departed);
  const allTodayLeft =
    dateFilter === today &&
    results.length > 0 &&
    results.every((r) => r.trip.departed);

  // "Next available" for this exact route/date.
  useEffect(() => {
    if (
      loading ||
      filteredResults.length > 0 ||
      !originFilter ||
      !destinationFilter
    ) {
      setNextDates([]);
      return;
    }
    let cancelled = false;
    setDatesLoading(true);
    const params = new URLSearchParams({
      origin: originFilter,
      destination: destinationFilter,
    });
    void fetch(`/api/routes/dates?${params.toString()}`, { cache: 'no-store' })
      .then((res) => parseApiResponse<{ dates: string[] }>(res))
      .then(({ ok, data }) => {
        if (!cancelled && ok) {
          setNextDates(
            (data.dates ?? []).filter((d) => d >= today && d !== dateFilter)
          );
        }
      })
      .catch(() => {
        if (!cancelled) setNextDates([]);
      })
      .finally(() => {
        if (!cancelled) setDatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loading, filteredResults.length, originFilter, destinationFilter, today, dateFilter]);

  const renderCard = ({ trip, returnTrip }: SearchResult) => {
    const bus = busMap.get(trip.busId);
    const amenities = bus?.amenities ?? [trip.busType];
    const availableSeats = trip.totalSeats - (trip.bookedSeats?.length ?? 0);
    const returnSeats = returnTrip
      ? returnTrip.totalSeats - (returnTrip.bookedSeats?.length ?? 0)
      : 0;

    return (
      <div
        key={trip.id}
        className={`rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition-all ${
          trip.departed
            ? 'opacity-50 grayscale'
            : 'hover:border-[#BBD9F5]'
        }`}
      >
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                {trip.busName}
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  trip.busType === 'AC'
                    ? 'bg-[#EAF3FC] text-[#0B6FD0]'
                    : trip.busType === 'Sleeper'
                    ? 'bg-[#FEF3E2] text-[#D97706]'
                    : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                {trip.busType}
              </span>
              <span className="text-xs font-medium text-[#94A3B8]">
                {trip.busNumber}
              </span>
              {trip.departed && (
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B]">
                  Departed - today&apos;s bus has already left
                </span>
              )}
            </div>

            {/* Row 1: onward timing */}
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-lg font-extrabold text-[#0F172A]">
                  {trip.departureTime}
                </div>
                <div className="text-xs font-medium text-[#64748B]">
                  {trip.origin}
                </div>
              </div>

              <div className="flex flex-col items-center">
                <span className="text-[11px] font-medium text-[#94A3B8]">
                  {trip.duration}
                </span>
                <div className="my-1 flex flex-col items-center gap-0.5 text-[#0B6FD0]">
                  {returnTrip ? (
                    <>
                      <ArrowRight className="h-3.5 w-3.5 text-[#0B6FD0]" />
                      <ArrowLeft className="-mt-2 h-3.5 w-3.5 text-[#BBD9F5]" />
                    </>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0B6FD0]" />
                      <span className="h-px w-14 bg-[#BBD9F5]" />
                      <ArrowRight className="h-3.5 w-3.5 text-[#0B6FD0]" />
                    </div>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
                  <Calendar className="h-3 w-3" />
                  {trip.travelDate}
                </span>
              </div>

              <div>
                <div className="text-lg font-extrabold text-[#0F172A]">
                  <ArrivalLabel
                    time={trip.arrivalTime}
                    offset={trip.arrivalDayOffset ?? 0}
                    travelDate={trip.travelDate}
                  />
                </div>
                <div className="text-xs font-medium text-[#64748B]">
                  {trip.destination}
                </div>
              </div>
            </div>

            {/* Row 2: return leg (always shown when it exists, even if departed) */}
            {returnTrip && (
              <div
                className={`flex flex-wrap items-center gap-3 rounded-2xl border border-[#BBD9F5]/60 bg-[#EAF3FC]/55 px-3.5 py-2.5 text-xs ${
                  returnTrip.departed ? 'opacity-60 grayscale' : ''
                }`}
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0B6FD0] ring-1 ring-[#BBD9F5]">
                  <ArrowLeftRight className="h-3 w-3" />
                  Return
                </span>
                <span className="font-semibold text-[#0F172A]">
                  {returnTrip.origin} → {returnTrip.destination}
                </span>
                <span className="text-[#64748B]">
                  {returnTrip.departureTime} →{' '}
                  <ArrivalLabel
                    time={returnTrip.arrivalTime}
                    offset={returnTrip.arrivalDayOffset ?? 0}
                    travelDate={returnTrip.travelDate}
                  />{' '}
                  ({returnTrip.duration})
                </span>
                {returnTrip.travelDate !== trip.travelDate && (
                  <span className="text-[#94A3B8]">{returnTrip.travelDate}</span>
                )}
                <span className="font-medium text-[#16A34A]">{returnSeats} seats left</span>
                {returnTrip.departed ? (
                  <span className="font-semibold text-[#64748B]">
                    Return bus departed
                  </span>
                ) : (
                  <Link
                    href={`/book/${returnTrip.id}`}
                    className="font-semibold text-[#0B6FD0] underline decoration-[#BBD9F5] underline-offset-2 hover:text-[#095BAD]"
                  >
                    Select return seats →
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {amenities.map((amenity) => (
                <span
                  key={amenity}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]"
                >
                  <Sparkles className="h-2.5 w-2.5 text-[#0B6FD0]" />
                  {amenity}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-row items-center justify-between gap-4 border-t border-[#E8EDF5] pt-4 md:flex-col md:items-end md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <div className="md:text-right">
              <div className="text-2xl font-extrabold text-[#0B6FD0]">
                ₹{trip.fare}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#16A34A] md:justify-end">
                <Users className="h-3.5 w-3.5" />
                {availableSeats} seats left
              </div>
            </div>

            <Link
              href={trip.departed ? '#' : `/book/${trip.id}`}
              aria-disabled={trip.departed}
              tabIndex={trip.departed ? -1 : undefined}
              onClick={(e) => {
                if (trip.departed) e.preventDefault();
              }}
              className={`inline-flex min-h-[44px] md:min-h-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                trip.departed
                  ? 'cursor-not-allowed bg-[#F1F5F9] text-[#94A3B8]'
                  : 'bg-[#0B6FD0] text-white shadow-[0_6px_16px_rgba(11,111,208,0.22)] hover:bg-[#095BAD]'
              }`}
            >
              <Clock className="hidden h-4 w-4 sm:inline" />
              {trip.departed ? 'Departed' : 'Select Seats'}
            </Link>
          </div>
        </div>
      </div>
    );
  };

  const nextAvailableChips = (
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {datesLoading ? (
        <span className="flex items-center gap-2 text-xs text-[#64748B]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B6FD0]" />
          Checking next available dates...
        </span>
      ) : (
        nextDates.map((date) => (
          <button
            key={date}
            type="button"
            onClick={() => changeDate(date)}
            className="rounded-full border border-[#BBD9F5] bg-[#EAF3FC] px-3.5 py-1.5 text-xs font-semibold text-[#0B6FD0] hover:bg-[#D6E9FA]"
          >
            {formatDateLabel(date, today)} · {date}
          </button>
        ))
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Route Bar */}
      <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <CityAutocomplete id="filter-origin" label="Origin" value={originFilter} onChange={setOriginFilter} placeholder="Any origin..." iconColor="text-[#0B6FD0]" allowAny />
          <div className="flex justify-center sm:self-end">
            <SwapCitiesButton
              onSwap={handleSwapCities}
              disabled={!originFilter && !destinationFilter}
            />
          </div>
          <CityAutocomplete id="filter-destination" label="Destination" value={destinationFilter} onChange={setDestinationFilter} placeholder="Any destination..." iconColor="text-[#DC2626]" allowAny />
          <div>
            <label htmlFor="filter-date" className={SEARCH_LABEL_CLASS}>
              Travel Date
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="filter-date"
                type="date"
                min={today}
                max={maxDate}
                value={dateFilter}
                onChange={(e) => changeDate(e.target.value)}
                className={`${SEARCH_INPUT_CLASS} pl-9 pr-3`}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex h-12 min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F7F9FC] sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </div>

        {/* 14-day date strip + picker for beyond */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto border-t border-[#E8EDF5] pt-3.5 pb-1 [scrollbar-width:thin]">
          {dateOptions.map((option) => (
            <button
              key={option.date}
              type="button"
              onClick={() => changeDate(option.date)}
              className={`flex h-14 min-w-[88px] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 text-center text-xs font-semibold transition-colors ${
                dateFilter === option.date
                  ? 'border-[#0B6FD0] bg-[#0B6FD0] text-white shadow-[0_6px_16px_rgba(11,111,208,0.22)]'
                  : 'border-[#E8EDF5] bg-white text-[#64748B] hover:border-[#BBD9F5] hover:bg-[#EAF3FC] hover:text-[#0B6FD0]'
              }`}
            >
              <span className="block">{option.label}</span>
              <span className={`block text-[10px] font-normal ${dateFilter === option.date ? 'text-white/80' : 'text-[#94A3B8]'}`}>
                {option.date.slice(5)}
              </span>
            </button>
          ))}
          <div className="ml-2 flex h-14 shrink-0 items-center gap-2 border-l border-[#E8EDF5] pl-3">
            <Calendar className="h-4 w-4 text-[#94A3B8]" />
            <input
              type="date"
              min={today}
              max={maxDate}
              value={dateFilter}
              onChange={(e) => changeDate(e.target.value)}
              aria-label="Choose a date beyond the next 14 days"
              className="h-10 rounded-full border border-[#E8EDF5] bg-[#F1F5F9] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0B6FD0] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Filter sidebar */}
        <aside className="lg:col-span-3">
          <div className="sticky top-24 space-y-6 rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <div className="flex items-center justify-between border-b border-[#E8EDF5] pb-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Filter className="h-4 w-4 text-[#0B6FD0]" />
                Filters
              </div>
              <button type="button" onClick={resetFilters} className="text-xs font-semibold text-[#0B6FD0] hover:underline">Reset</button>
            </div>

            <div>
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">Bus Type</h3>
              <div className="space-y-2">
                {(['AC', 'Non-AC', 'Sleeper'] as BusType[]).map((type) => (
                  <label key={type} className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm text-[#0F172A] hover:bg-[#F7F9FC]">
                    <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleBusType(type)} className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0B6FD0] focus:ring-[#BBD9F5]" />
                    <span className="font-medium">{type}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E8EDF5] pt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">Max Fare</h3>
                <span className="text-sm font-bold text-[#0B6FD0]">₹{effectiveMaxFare}</span>
              </div>
              <input type="range" min={100} max={highestFare} step={50} value={effectiveMaxFare} onChange={(e) => setMaxFare(Number(e.target.value))} className="w-full accent-[#0B6FD0]" />
              <div className="mt-1 flex justify-between text-[11px] text-[#94A3B8]">
                <span>₹100</span><span>₹{highestFare}</span>
              </div>
            </div>

            <div className="border-t border-[#E8EDF5] pt-5">
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">Departure Window</h3>
              <div className="space-y-1.5">
                {[
                  { value: 'all', label: 'Any Time' },
                  { value: 'morning', label: 'Morning (06:00 - 12:00)' },
                  { value: 'afternoon', label: 'Afternoon (12:00 - 18:00)' },
                  { value: 'night', label: 'Night (18:00 - 06:00)' },
                ].map((opt) => (
                  <button key={opt.value} type="button" onClick={() => setDepartureWindow(opt.value as DepartureWindow)} className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${departureWindow === opt.value ? 'bg-[#EAF3FC] text-[#0B6FD0] ring-1 ring-[#BBD9F5]' : 'text-[#64748B] hover:bg-[#F7F9FC]'}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#E8EDF5] pt-5">
              <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">Sort By</h3>
              <div className="flex gap-2">
                {([
                  ['departure', 'Departure'],
                  ['fare', 'Lowest fare'],
                ] as [SortBy, string][]).map(([value, label]) => (
                  <button key={value} type="button" onClick={() => setSortBy(value)} className={`flex-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${sortBy === value ? 'border-[#BBD9F5] bg-[#EAF3FC] text-[#0B6FD0]' : 'border-[#E8EDF5] bg-white text-[#64748B] hover:bg-[#F7F9FC]'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Results */}
        <section className="space-y-4 lg:col-span-9">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
              {loading
                ? 'Searching MongoDB Schedules...'
                : `${filteredResults.length} bus${filteredResults.length === 1 ? '' : 'es'} on ${formatDateLabel(dateFilter, today)}`}
            </h1>
            {(originFilter || destinationFilter) && (
              <span className="text-xs font-medium text-[#64748B]">
                Showing matches for{' '}
                <strong className="text-[#0F172A]">
                  {originFilter || 'Any'} → {destinationFilter || 'Any'}
                </strong>
              </span>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-4 text-sm text-[#DC2626]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-[20px] border border-[#E8EDF5] bg-white p-12 text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
              <Loader2 className="h-5 w-5 animate-spin text-[#0B6FD0]" />
              Loading bus schedules...
            </div>
          ) : filteredResults.length === 0 && !allTodayLeft ? (
            <div className="rounded-[20px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
              <BusIcon className="mx-auto h-10 w-10 text-[#94A3B8]" />
              <h2 className="mt-3 text-base font-bold text-[#0F172A]">
                No buses on {formatDateLabel(dateFilter, today)} for{' '}
                {originFilter || 'Any'} → {destinationFilter || 'Any'}
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                These routes run on selected days and are renewed up to 60 days
                ahead. Pick another date below.
              </p>
              {nextDates.length > 0 && (
                <p className="mt-4 text-xs font-semibold text-[#64748B]">
                  Next available
                </p>
              )}
              {nextAvailableChips}
              <button
                type="button"
                onClick={() => changeDate(addDaysIST(today, 1))}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0B6FD0] px-5 py-2 text-xs font-semibold text-white hover:bg-[#095BAD]"
              >
                Tomorrow
              </button>
            </div>
          ) : (
            <>
              {allTodayLeft && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D97706]/25 bg-[#FEF3E2] p-4 text-xs font-medium text-[#D97706]">
                  <span>
                    All of today&apos;s buses have left. Check tomorrow&apos;s
                    buses
                  </span>
                  <button
                    type="button"
                    onClick={() => changeDate(addDaysIST(today, 1))}
                    className="rounded-full bg-[#D97706] px-4 py-1.5 font-semibold text-white hover:bg-amber-700"
                  >
                    Tomorrow
                  </button>
                </div>
              )}

              {departed.length > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#D97706]/25 bg-[#FEF3E2] p-3.5 text-xs font-medium text-[#D97706]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {departed.length} bus{departed.length === 1 ? '' : 'es'}{' '}
                    already left today. Remaining buses are available for
                    booking below.
                  </span>
                </div>
              )}

              <div className="space-y-4">
                {upcoming.map(renderCard)}
                {departed.length > 0 && (
                  <div className="flex items-center gap-3 pt-2">
                    <span className="h-px flex-1 bg-[#E8EDF5]" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                      Already departed today
                    </span>
                    <span className="h-px flex-1 bg-[#E8EDF5]" />
                  </div>
                )}
                {departed.map(renderCard)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function BusesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
          Loading bus schedules...
        </div>
      }
    >
      <BusesContent />
    </Suspense>
  );
}
