'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  ChevronDown,
  Clock,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import CityAutocomplete from '@/components/CityAutocomplete';
import { parseApiResponse } from '@/lib/client-api';
import { addDaysIST, getTodayIST, isScheduleInPastIST } from '@/lib/date-ist';
import {
  calculateTripDuration,
  suggestedArrivalDayOffset,
  tripDurationMinutes,
} from '@/lib/trip-utils';
import { useAppState } from '@/context/AppStateContext';
import {
  BusType,
  DAYS_OF_WEEK,
  DayOfWeek,
  RouteService,
  Schedule,
} from '@/types';

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WEEKENDS: DayOfWeek[] = ['Sat', 'Sun'];
const OFFSET_OPTIONS = [0, 1, 2, 3, 4, 5];
type ResultTab = 'upcoming' | 'past' | 'all';

function isPast(schedule: Schedule): boolean {
  return isScheduleInPastIST(schedule.travelDate, schedule.departureTime);
}

function DayBadge({ offset }: { offset: number }) {
  if (!offset) return null;
  return (
    <sup className="ml-0.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-bold text-amber-700">
      +{offset}
    </sup>
  );
}

function daysLabel(days: DayOfWeek[]): string {
  if (days.length === 7) return 'Daily';
  if (days.length === 5 && WEEKDAYS.every((d) => days.includes(d))) return 'Mon-Fri';
  if (days.length === 2 && WEEKENDS.every((d) => days.includes(d))) return 'Weekends';
  return days.join(', ');
}

export default function AdminBusesPage() {
  const { addBusAndSchedule, deleteSchedule } = useAppState();

  const [services, setServices] = useState<RouteService[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [serviceBookingCounts, setServiceBookingCounts] = useState<
    Record<string, number>
  >({});
  const [tripTabs, setTripTabs] = useState<Record<string, ResultTab>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const [cleanupConfirm, setCleanupConfirm] = useState<number | null>(null);
  const [pauseConfirm, setPauseConfirm] = useState<{
    service: RouteService;
    count: number;
  } | null>(null);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null);
  const [cleaningPast, setCleaningPast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    service: RouteService;
    count: number;
  } | null>(null);

  // Create Route form
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [busName, setBusName] = useState('');
  const [busNumber, setBusNumber] = useState('');
  const [busType, setBusType] = useState<BusType>('AC');
  const [totalSeats, setTotalSeats] = useState('32');
  const [amenitiesText, setAmenitiesText] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [arrivalTime, setArrivalTime] = useState('');
  const [arrivalDayOffset, setArrivalDayOffset] = useState(0);
  const [fare, setFare] = useState('');
  const [operatingDays, setOperatingDays] = useState<DayOfWeek[]>([
    ...DAYS_OF_WEEK,
  ]);
  const [startDate, setStartDate] = useState(() => getTodayIST());
  const [createReturn, setCreateReturn] = useState(true);
  const [returnDepartureTime, setReturnDepartureTime] = useState('');
  const [returnArrivalTime, setReturnArrivalTime] = useState('');
  const [returnArrivalDayOffset, setReturnArrivalDayOffset] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const duration = useMemo(
    () =>
      departureTime && arrivalTime
        ? calculateTripDuration(departureTime, arrivalTime, arrivalDayOffset)
        : '--',
    [departureTime, arrivalTime, arrivalDayOffset]
  );
  const returnDuration = useMemo(() => {
    const dep = returnDepartureTime || departureTime;
    const arr = returnArrivalTime || arrivalTime;
    return dep && arr
      ? calculateTripDuration(dep, arr, returnArrivalDayOffset)
      : '--';
  }, [returnDepartureTime, returnArrivalTime, departureTime, arrivalTime, returnArrivalDayOffset]);

  const cards = useMemo(
    () =>
      services.map((service) => {
        const trips = schedules.filter((t) => t.serviceId === service.id);
        const dates = trips
          .map((t) => t.travelDate || '')
          .filter(Boolean)
          .sort();
        const tab = tripTabs[service.id] ?? 'upcoming';
        const shown = trips.filter((t) =>
          tab === 'all' ? true : tab === 'upcoming' ? !isPast(t) : isPast(t)
        );
        const upcoming = trips.filter((t) => !isPast(t));
        const booked = upcoming.reduce((sum, t) => sum + (t.bookedSeats?.length ?? 0), 0);
        const seats = upcoming.reduce((sum, t) => sum + t.totalSeats, 0);
        return {
          service,
          trips,
          shown,
          tab,
          upcoming: upcoming.length,
          past: trips.length - upcoming.length,
          through: dates.length ? dates[dates.length - 1] : '—',
          occupancy: Math.round((booked / Math.max(seats, 1)) * 100),
          bookings: serviceBookingCounts[service.id] ?? 0,
        };
      }),
    [services, schedules, tripTabs, serviceBookingCounts]
  );

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/buses', {
        credentials: 'include',
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<{
        services: RouteService[];
        schedules: Schedule[];
        serviceBookingCounts?: Record<string, number>;
      }>(res);
      if (!ok) {
        setError(data.error ?? 'Failed to load routes and schedules.');
        return;
      }
      setServices(data.services ?? []);
      setSchedules(data.schedules ?? []);
      setServiceBookingCounts(data.serviceBookingCounts ?? {});
    } catch {
      setError('Network error while loading schedules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAdminData();
  }, [fetchAdminData]);

  const toggleDay = (day: DayOfWeek) => {
    setOperatingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetForm = () => {
    setBusName('');
    setBusNumber('');
    setOrigin('');
    setDestination('');
    setDepartureTime('');
    setArrivalTime('');
    setArrivalDayOffset(0);
    setFare('');
    setStartDate(getTodayIST());
    setReturnDepartureTime('');
    setReturnArrivalTime('');
    setReturnArrivalDayOffset(0);
    setAdvancedOpen(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    if (!busName.trim() || !busNumber.trim()) {
      setFormError('Please provide both bus name and bus number.');
      return;
    }
    if (!origin.trim() || !destination.trim()) {
      setFormError('Please select both origin and destination cities.');
      return;
    }
    if (origin.trim().toLowerCase() === destination.trim().toLowerCase()) {
      setFormError('Origin and destination cities must be different.');
      return;
    }
    if (!departureTime || !arrivalTime) {
      setFormError('Please select both departure and arrival times.');
      return;
    }
    if (operatingDays.length === 0) {
      setFormError('Please select at least one operating day.');
      return;
    }
    const parsedSeats = Number.parseInt(totalSeats, 10);
    const parsedFare = Number.parseInt(fare, 10);
    if (Number.isNaN(parsedSeats) || parsedSeats < 12 || parsedSeats > 60) {
      setFormError('Total seats must be between 12 and 60.');
      return;
    }
    if (Number.isNaN(parsedFare) || parsedFare < 100) {
      setFormError('Fare must be at least ₹100.');
      return;
    }
    if (tripDurationMinutes(departureTime, arrivalTime, arrivalDayOffset) <= 0) {
      setFormError('Arrival must be after departure. Use the "Arrives" selector for overnight trips.');
      return;
    }
    if (
      startDate &&
      startDate < getTodayIST()
    ) {
      setFormError('First run date cannot be in the past.');
      return;
    }
    if (
      createReturn &&
      (!returnDepartureTime ||
        !returnArrivalTime ||
        tripDurationMinutes(returnDepartureTime, returnArrivalTime, returnArrivalDayOffset) <= 0)
    ) {
      setFormError('Return arrival must be after return departure.');
      return;
    }

    const amenities = amenitiesText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    setSaving(true);
    const result = await addBusAndSchedule({
      busName,
      busNumber,
      busType,
      totalSeats: parsedSeats,
      amenities: amenities.length > 0 ? amenities : [busType],
      origin,
      destination,
      departureTime,
      arrivalTime,
      arrivalDayOffset,
      fare: parsedFare,
      operatingDays,
      startDate: startDate || getTodayIST(),
      createReturn,
      returnDepartureTime: createReturn ? returnDepartureTime : undefined,
      returnArrivalTime: createReturn ? returnArrivalTime : undefined,
      returnArrivalDayOffset: createReturn ? returnArrivalDayOffset : undefined,
    });
    setSaving(false);

    if (!result.success) {
      setFormError(result.error ?? 'Could not create route.');
      return;
    }
    setNotice(
      `${result.created ?? 0} trips created, ${result.skipped ?? 0} already existed. This route stays active until you delete it.`
    );
    resetForm();
    setIsModalOpen(false);
    await fetchAdminData();
  };

  const deleteService = async (service: RouteService, force = false) => {
    setDeletingServiceId(service.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/services/${service.id}${force ? '?force=true' : ''}`,
        { method: 'DELETE', credentials: 'include' }
      );
      const { ok, data } = await parseApiResponse<{
        error?: string;
        confirmedBookings?: number;
        deletedTrips?: number;
        cancelledBookings?: number;
      }>(res);
      if (!ok && res.status === 409) {
        setConfirmDelete({
          service,
          count: data.confirmedBookings ?? 0,
        });
        setError(data.error ?? 'This route has confirmed bookings.');
        return;
      }
      if (!ok) {
        setError(data.error ?? 'Could not delete route.');
        return;
      }
      setConfirmDelete(null);
      setNotice(
        `Route deleted. ${data.deletedTrips ?? 0} future trips removed; past trips kept for history${
          data.cancelledBookings ? `; ${data.cancelledBookings} bookings cancelled` : ''
        }.`
      );
      await fetchAdminData();
    } catch {
      setError('Network error while deleting route.');
    } finally {
      setDeletingServiceId(null);
    }
  };

  const handleDeleteExpired = async () => {
    setCleaningPast(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/schedules?scope=past', {
        method: 'DELETE',
        credentials: 'include',
      });
      const { ok, data } = await parseApiResponse<{
        message?: string;
        deleted?: number;
      }>(res);
      if (!ok) {
        setError(data.error ?? 'Could not clean up old trips.');
        return;
      }
      setNotice(data.message ?? 'Old trips removed.');
      setMenuOpen(false);
      setCleanupConfirm(null);
      await fetchAdminData();
    } catch {
      setError('Network error while cleaning up old trips.');
    } finally {
      setCleaningPast(false);
    }
  };

  const toggleServiceActive = async (service: RouteService) => {
    setTogglingServiceId(service.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/services/${service.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ active: !service.active }),
      });
      const { ok, data } = await parseApiResponse<{ error?: string }>(res);
      if (!ok) {
        setError(data.error ?? 'Could not update this route.');
        return;
      }
      setNotice(
        service.active
          ? 'Route paused. Its future trips are hidden from search; existing bookings stay valid.'
          : 'Route resumed and future trips topped up.'
      );
      setPauseConfirm(null);
      await fetchAdminData();
    } catch {
      setError('Network error while updating the route.');
    } finally {
      setTogglingServiceId(null);
    }
  };

  const requestPause = (service: RouteService) => {
    const count = serviceBookingCounts[service.id] ?? 0;
    if (count > 0) {
      setPauseConfirm({ service, count });
      return;
    }
    void toggleServiceActive(service);
  };

  const handleDeleteTrip = async (scheduleId: string) => {
    setDeletingId(scheduleId);
    setError(null);
    const result = await deleteSchedule(scheduleId);
    setDeletingId(null);
    if (!result.success) {
      setError(result.error ?? 'Failed to delete trip.');
      return;
    }
    setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bus Routes &amp; Services
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Permanent routes auto-renewed up to 60 days ahead with per-date seat
            inventory
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              aria-label="More actions"
            >
              <MoreHorizontal className="h-4 w-4" />
              More
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setCleanupConfirm(schedules.filter((t) => isPast(t)).length);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  Clean up old trips
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Create Route
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Loading routes and schedules...
        </div>
      ) : (
        <div className="space-y-4">
          {cards.map(({ service, trips, shown, tab, upcoming, past, through, occupancy, bookings }) => {
            const isExpanded = expanded.has(service.id);
            return (
              <div
                key={service.id}
                className="rounded-2xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(service.id)}
                    className="flex flex-1 items-start gap-3 text-left"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <BusIcon className="h-4 w-4" />
                    </span>
                    <span className="space-y-1.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">
                          {service.busName}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {service.busType}
                        </span>
                        <span className="text-xs font-medium text-slate-400">
                          {service.busNumber}
                        </span>
                        {service.return.enabled && (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                            Has return trip
                          </span>
                        )}
                        {!service.active && (
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            Paused
                          </span>
                        )}
                        <ChevronDown
                          className={`h-4 w-4 text-slate-400 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                      <span className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                          {service.origin}
                          <ArrowRight className="h-3.5 w-3.5 text-indigo-600" />
                          {service.destination}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {service.departureTime} → {service.arrivalTime}
                          <DayBadge offset={service.arrivalDayOffset} />
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          through {through}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {daysLabel(service.operatingDays)}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                        <span className="text-emerald-700">{upcoming} upcoming</span>
                        <span className="text-slate-400">{past} past</span>
                        <span className="text-indigo-700">
                          Upcoming occupancy {occupancy}%
                        </span>
                      </span>
                    </span>
                  </button>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={togglingServiceId === service.id}
                        onClick={() =>
                          service.active
                            ? requestPause(service)
                            : void toggleServiceActive(service)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-60 ${
                          service.active
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {togglingServiceId === service.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : service.active ? (
                          <PauseCircle className="h-3.5 w-3.5" />
                        ) : (
                          <PlayCircle className="h-3.5 w-3.5" />
                        )}
                        {service.active ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingServiceId === service.id}
                        onClick={() => void deleteService(service)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        {deletingServiceId === service.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        Delete route
                      </button>
                    </div>
                    <p className="max-w-[260px] text-right text-[10px] text-slate-400">
                      Removes this route and all its future trips. Past trips are
                      kept.
                    </p>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 px-5 py-3">
                    <div className="mb-3 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {(
                        [
                          ['upcoming', 'Upcoming', upcoming],
                          ['past', 'Past', past],
                          ['all', 'All', trips.length],
                        ] as [ResultTab, string, number][]
                      ).map(([key, label, count]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setTripTabs((prev) => ({ ...prev, [service.id]: key }))
                          }
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            tab === key
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 hover:bg-white'
                          }`}
                        >
                          {label} ({count})
                        </button>
                      ))}
                    </div>
                    {shown.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-400">
                        No {tab} trips for this route.
                      </p>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="text-[11px] uppercase tracking-wider text-slate-400">
                          <tr>
                            <th className="py-2">Date</th>
                            <th>Leg</th>
                            <th>Times</th>
                            <th>Status</th>
                            <th>Seats</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {shown.map((trip) => {
                            const tripPast = isPast(trip);
                            return (
                              <tr key={trip.id}>
                                <td className="py-2 font-semibold text-slate-800">
                                  {trip.travelDate}
                                </td>
                                <td className="text-slate-500">
                                  {trip.isReturnLeg ? 'Return' : 'Onward'}
                                </td>
                                <td className="text-slate-600">
                                  {trip.departureTime} → {trip.arrivalTime}
                                  <DayBadge offset={trip.arrivalDayOffset ?? 0} />
                                  <span className="ml-1 text-[10px] text-slate-400">
                                    ({addDaysIST(trip.travelDate || getTodayIST(), trip.arrivalDayOffset ?? 0)})
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      tripPast
                                        ? 'bg-slate-100 text-slate-600'
                                        : 'bg-emerald-100 text-emerald-700'
                                    }`}
                                  >
                                    {tripPast ? 'Departed' : 'Upcoming'}
                                  </span>
                                </td>
                                <td className="text-slate-600">
                                  {trip.bookedSeats?.length ?? 0}/{trip.totalSeats}
                                </td>
                                <td className="text-right">
                                  <button
                                    type="button"
                                    disabled={deletingId === trip.id}
                                    onClick={() => void handleDeleteTrip(trip.id)}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                                  >
                                    {deletingId === trip.id ? '...' : 'Delete'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {cards.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
              No routes yet. Click &ldquo;Create Route&rdquo; to add a permanent
              service.
            </div>
          )}
        </div>
      )}

      {cleanupConfirm !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">
              Clean up old trips?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              <strong>{cleanupConfirm}</strong> past trip
              {cleanupConfirm === 1 ? '' : 's'} with no confirmed bookings will
              be deleted. Past trips that have confirmed bookings are skipped.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCleanupConfirm(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={cleaningPast}
                onClick={() => void handleDeleteExpired()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {cleaningPast && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete {cleanupConfirm} old trip{cleanupConfirm === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pauseConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">Pause this route?</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {pauseConfirm.service.busName}: {pauseConfirm.service.origin} →{' '}
              {pauseConfirm.service.destination} has{' '}
              <strong>{pauseConfirm.count}</strong> upcoming confirmed booking
              {pauseConfirm.count === 1 ? '' : 's'}. Pausing hides its future
              trips from search but keeps those bookings valid and visible.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPauseConfirm(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep active
              </button>
              <button
                type="button"
                onClick={() => void toggleServiceActive(pauseConfirm.service)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <PauseCircle className="h-3.5 w-3.5" />
                Pause route
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">Delete route?</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {confirmDelete.service.busName}: {confirmDelete.service.origin} →{' '}
              {confirmDelete.service.destination} has{' '}
              <strong>{confirmDelete.count}</strong> upcoming confirmed booking
              {confirmDelete.count === 1 ? '' : 's'}. Cancel them and delete the
              route? Past trips remain for history.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep route
              </button>
              <button
                type="button"
                disabled={deletingServiceId !== null}
                onClick={() => void deleteService(confirmDelete.service, true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingServiceId !== null && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Cancel {confirmDelete.count} booking
                {confirmDelete.count === 1 ? '' : 's'} and delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Route Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Create Route</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-medium text-indigo-800">
              This route runs automatically on the selected days and is renewed
              up to 60 days ahead until you delete it.
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Bus / Operator Name
                  </label>
                  <input
                    type="text"
                    value={busName}
                    onChange={(e) => setBusName(e.target.value)}
                    placeholder="Enter operator or bus name"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Bus Number
                  </label>
                  <input
                    type="text"
                    value={busNumber}
                    onChange={(e) => setBusNumber(e.target.value)}
                    placeholder="e.g. MH-01-AB-1234"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Bus Type
                  </label>
                  <select
                    value={busType}
                    onChange={(e) => setBusType(e.target.value as BusType)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  >
                    <option value="AC">AC</option>
                    <option value="Non-AC">Non-AC</option>
                    <option value="Sleeper">Sleeper</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Total Seats (12–60)
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={60}
                    value={totalSeats}
                    onChange={(e) => setTotalSeats(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Fare (₹)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                    placeholder="e.g. 850"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Amenities (comma-separated)
                </label>
                <input
                  type="text"
                  value={amenitiesText}
                  onChange={(e) => setAmenitiesText(e.target.value)}
                  placeholder="AC, Wi-Fi, Charging Point"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Operating Days
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setOperatingDays([...DAYS_OF_WEEK])} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">Everyday</button>
                    <button type="button" onClick={() => setOperatingDays([...WEEKDAYS])} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">Weekdays</button>
                    <button type="button" onClick={() => setOperatingDays([...WEEKENDS])} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">Weekends</button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAYS_OF_WEEK.map((day) => {
                    const selected = operatingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Onward */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Onward Trip
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <CityAutocomplete id="admin-origin" label="Origin" value={origin} onChange={setOrigin} placeholder="Select origin city..." iconColor="text-indigo-600" />
                  <CityAutocomplete id="admin-destination" label="Destination" value={destination} onChange={setDestination} placeholder="Select destination city..." iconColor="text-rose-500" />
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Departure</label>
                    <input type="time" value={departureTime} onChange={(e) => { setDepartureTime(e.target.value); setArrivalDayOffset(suggestedArrivalDayOffset(e.target.value, arrivalTime)); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Arrival</label>
                    <input type="time" value={arrivalTime} onChange={(e) => { setArrivalTime(e.target.value); setArrivalDayOffset(suggestedArrivalDayOffset(departureTime, e.target.value)); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Arrives</label>
                    <select value={arrivalDayOffset} onChange={(e) => setArrivalDayOffset(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                      {OFFSET_OPTIONS.map((o) => (
                        <option key={o} value={o}>{o === 0 ? 'Same day' : o === 1 ? 'Next day (+1)' : `+${o} days`}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Duration</label>
                    <div className="flex h-[38px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 text-sm font-bold text-indigo-700">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>{duration}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Return */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={createReturn} onChange={(e) => setCreateReturn(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                  <div>
                    <span className="text-sm font-semibold text-slate-900">Also create return trip</span>
                    <span className="ml-2 text-xs text-slate-500">({destination || 'Dest'} → {origin || 'Origin'})</span>
                  </div>
                  <RefreshCw className="ml-auto h-4 w-4 text-indigo-600" />
                </label>
                {createReturn && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Return Departure</label>
                      <input type="time" value={returnDepartureTime} onChange={(e) => { setReturnDepartureTime(e.target.value); setReturnArrivalDayOffset(suggestedArrivalDayOffset(e.target.value, returnArrivalTime || arrivalTime)); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Return Arrival</label>
                      <input type="time" value={returnArrivalTime} onChange={(e) => { setReturnArrivalTime(e.target.value); setReturnArrivalDayOffset(suggestedArrivalDayOffset(returnDepartureTime || departureTime, e.target.value)); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Arrives</label>
                      <select value={returnArrivalDayOffset} onChange={(e) => setReturnArrivalDayOffset(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                        {OFFSET_OPTIONS.map((o) => (
                          <option key={o} value={o}>{o === 0 ? 'Same day' : o === 1 ? 'Next day (+1)' : `+${o} days`}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Duration</label>
                      <div className="flex h-[38px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 text-sm font-bold text-indigo-700">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{returnDuration}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  Advanced
                  <ChevronDown className={`h-4 w-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
                </button>
                {advancedOpen && (
                  <div className="mt-3 max-w-xs">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">First run date (optional)</label>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create Route
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
