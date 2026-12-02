'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  LogIn,
  Ticket,
  XCircle,
} from 'lucide-react';
import ArrivalLabel from '@/components/ArrivalLabel';
import BookingStatusChip from '@/components/BookingStatusChip';
import TicketModal from '@/components/TicketModal';
import { useAppState } from '@/context/AppStateContext';
import { parseApiResponse } from '@/lib/client-api';
import { Booking } from '@/types';

type MyTab = 'upcoming' | 'departed' | 'cancelled';
interface Counts {
  upcoming: number;
  departed: number;
  cancelled: number;
  all: number;
}

function departsHint(booking: Booking): string {
  const diff = new Date(booking.departureAt).getTime() - Date.now();
  if (diff <= 0) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Departs in ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Departs in ${hours}h ${mins % 60}m`;
  const d = new Date(booking.departureAt);
  return `Departs ${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)}`;
}

function MyBookingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, authLoading, cancelBooking, handleBlockedResponse } =
    useAppState();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [counts, setCounts] = useState<Counts>({
    upcoming: 0,
    departed: 0,
    cancelled: 0,
    all: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<MyTab>('upcoming');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const justBookedRef = searchParams.get('booked');

  const fetchMyBookings = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/bookings/my', {
        credentials: 'include',
        cache: 'no-store',
      });
      const { ok, status, data } = await parseApiResponse<{
        bookings: Booking[];
        counts: Counts;
      }>(res);

      if (status === 403 && data.code === 'USER_BLOCKED') {
        handleBlockedResponse(currentUser);
        return;
      }
      if (!ok) {
        setError(data.error ?? 'Failed to fetch your bookings.');
        return;
      }
      setBookings(data.bookings ?? []);
      if (data.counts) setCounts(data.counts);
    } catch {
      setError('Network error while loading bookings.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, handleBlockedResponse]);

  useEffect(() => {
    if (authLoading) return;
    if (currentUser?.status === 'blocked') {
      router.replace('/blocked');
      return;
    }
    if (currentUser) void fetchMyBookings();
    else setLoading(false);
  }, [authLoading, currentUser, router, fetchMyBookings]);

  const filteredBookings = useMemo(() => {
    const list = bookings.filter((b) => b.phase === tab);
    const dir = tab === 'upcoming' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (tab === 'cancelled')
        return (
          dir * (new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime())
        );
      return (
        dir *
        (new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime())
      );
    });
  }, [bookings, tab]);

  const handleCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setError(null);
    const result = await cancelBooking(bookingId);
    setCancellingId(null);
    if (!result.success) {
      setError(result.error ?? 'Could not cancel ticket.');
      return;
    }
    await fetchMyBookings();
  };

  if (authLoading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2 px-4 py-16 text-sm text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0B6FD0]" />
        Checking session...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <Ticket className="mx-auto h-10 w-10 text-[#0B6FD0]" />
          <h1 className="mt-3 text-xl font-bold text-[#0F172A]">
            Sign in to view your bookings
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Access your confirmed E-Tickets, seat details, and cancellation
            options stored in MongoDB.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B6FD0] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#095BAD]"
          >
            <LogIn className="h-4 w-4" />
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  if (currentUser.status === 'blocked') return null;

  const emptyMessage =
    tab === 'upcoming'
      ? 'No upcoming trips - Search buses'
      : tab === 'departed'
      ? 'No past trips yet'
      : 'No cancelled tickets';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage upcoming bus journeys and download E-Tickets for{' '}
            <span className="font-semibold text-[#0F172A]">
              {currentUser.name}
            </span>
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E8EDF5] bg-white p-1 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          {(
            [
              ['upcoming', 'Upcoming'],
              ['departed', 'Past'],
              ['cancelled', 'Cancelled'],
            ] as [MyTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#0B6FD0] text-white'
                  : 'text-[#64748B] hover:bg-[#F7F9FC]'
              }`}
            >
              {label} ({counts[key]})
            </button>
          ))}
        </div>
      </div>

      {justBookedRef && (
        <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-[#16A34A]/20 bg-[#E8F7EE] p-4 text-sm font-medium text-[#16A34A]">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A]" />
          <span>
            Booking confirmed! Your reference is{' '}
            <strong className="font-bold">{justBookedRef}</strong>. Your seats
            are now saved in MongoDB.
          </span>
        </div>
      )}

      {error && (
        <div className="mt-5 flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-4 text-sm text-[#DC2626]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-2 rounded-[20px] border border-[#E8EDF5] bg-white p-12 text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <Loader2 className="h-5 w-5 animate-spin text-[#0B6FD0]" />
          Loading your bookings...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="mt-8 rounded-[20px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h2 className="mt-3 text-base font-bold text-[#0F172A]">
            {emptyMessage}
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            {tab === 'upcoming'
              ? 'Search available intercity buses to book your next trip.'
              : 'Your tickets will appear here when their status changes.'}
          </p>
          <Link
            href="/buses"
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0B6FD0] px-5 py-2 text-xs font-semibold text-white hover:bg-[#095BAD]"
          >
            Search Buses
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredBookings.map((booking) => {
            const isCancelling = cancellingId === booking.id;
            const canCancel = booking.phase === 'upcoming';

            return (
              <div
                key={booking.id}
                className={`rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)] ${
                  booking.phase === 'departed' || booking.phase === 'cancelled'
                    ? 'opacity-70'
                    : ''
                }`}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="whitespace-nowrap rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-bold text-[#0F172A]">
                        {booking.bookingRef}
                      </span>
                      <BookingStatusChip booking={booking} compact />
                      {booking.phase === 'upcoming' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B6FD0]">
                          <Clock className="h-3 w-3" />
                          {departsHint(booking)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-lg font-bold text-[#0F172A]">
                      <span>{booking.origin}</span>
                      <ArrowRight className="h-4 w-4 text-[#0B6FD0]" />
                      <span>{booking.destination}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                      <span className="inline-flex items-center gap-1">
                        <BusIcon className="h-3.5 w-3.5 text-[#94A3B8]" />
                        {booking.busName} ({booking.busNumber})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                        {booking.travelDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                        {booking.departureTime}
                        {booking.arrivalTime ? ' - ' : ''}
                        {booking.arrivalTime && (
                          <ArrivalLabel
                            time={booking.arrivalTime}
                            offset={booking.arrivalDayOffset ?? 0}
                            travelDate={booking.travelDate}
                            showDate
                          />
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                      <span className="font-medium text-[#64748B]">Seats:</span>
                      {booking.passengers.map((p) => (
                        <span
                          key={p.seatNumber}
                          className="rounded-full bg-[#EAF3FC] px-2.5 py-0.5 font-semibold text-[#0B6FD0]"
                        >
                          {p.seatNumber} ({p.name.split(' ')[0]})
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-row items-center justify-between gap-4 border-t border-[#E8EDF5] pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <div className="text-xs text-[#94A3B8]">Total Fare</div>
                      <div className="text-xl font-extrabold text-[#0F172A]">
                        ₹{booking.totalAmount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(booking)}
                        className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F7F9FC]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View E-Ticket
                      </button>

                      {canCancel && (
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={() => void handleCancel(booking.id)}
                          className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-full border border-[#DC2626]/20 bg-[#FDECEC] px-4 py-2 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#DC2626]/10 disabled:opacity-60"
                        >
                          {isCancelling ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {isCancelling ? 'Cancelling...' : 'Cancel Ticket'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TicketModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
      />
    </div>
  );
}

export default function MyBookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">
          Loading your bookings...
        </div>
      }
    >
      <MyBookingsContent />
    </Suspense>
  );
}
