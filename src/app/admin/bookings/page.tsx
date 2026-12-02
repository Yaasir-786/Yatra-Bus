'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  Loader2,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import ArrivalLabel from '@/components/ArrivalLabel';
import BookingStatusChip from '@/components/BookingStatusChip';
import TicketModal from '@/components/TicketModal';
import { useAppState } from '@/context/AppStateContext';
import { parseApiResponse } from '@/lib/client-api';
import { Booking } from '@/types';

type PhaseTab = 'upcoming' | 'departed' | 'cancelled' | 'all';

interface Counts {
  upcoming: number;
  departed: number;
  cancelled: number;
  all: number;
}

export default function AdminBookingsPage() {
  const { cancelBooking } = useAppState();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [counts, setCounts] = useState<Counts>({
    upcoming: 0,
    departed: 0,
    cancelled: 0,
    all: 0,
  });
  const [passengers, setPassengers] = useState({
    upcomingPassengers: 0,
    departedPassengers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [phase, setPhase] = useState<PhaseTab>('upcoming');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ phase });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/admin/bookings?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<{
        bookings: Booking[];
        counts: Counts;
        passengers: {
          upcomingPassengers: number;
          departedPassengers: number;
        };
      }>(res);
      if (!ok) {
        setError(data.error ?? 'Failed to load bookings.');
        return;
      }
      setBookings(data.bookings ?? []);
      if (data.counts) setCounts(data.counts);
      if (data.passengers) setPassengers(data.passengers);
    } catch {
      setError('Network error while loading bookings.');
    } finally {
      setLoading(false);
    }
  }, [phase, searchQuery]);

  useEffect(() => {
    void fetchBookings();
  }, [fetchBookings]);

  const handleCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setError(null);
    const result = await cancelBooking(bookingId);
    setCancellingId(null);
    if (!result.success) {
      setError(result.error ?? 'Could not cancel booking.');
      return;
    }
    await fetchBookings();
  };

  const tabs: [PhaseTab, string][] = [
    ['upcoming', 'Upcoming'],
    ['departed', 'Departed'],
    ['cancelled', 'Cancelled'],
    ['all', 'All'],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          All Bookings
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Upcoming and completed tickets, passenger totals, and E-Tickets
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-3.5 text-xs font-medium text-[#DC2626]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] border border-[#BBD9F5] bg-[#EAF3FC]/75 p-4 text-sm shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <p className="text-xs font-semibold text-[#0B6FD0]">Upcoming</p>
          <p className="mt-1 font-bold text-[#0F172A]">
            {counts.upcoming} bookings · {passengers.upcomingPassengers} passengers
          </p>
        </div>
        <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-4 text-sm shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <p className="text-xs font-semibold text-[#64748B]">Departed</p>
          <p className="mt-1 font-bold text-[#0F172A]">
            {counts.departed} bookings · {passengers.departedPassengers} passengers
          </p>
        </div>
        <div className="rounded-[20px] border border-[#DC2626]/20 bg-[#FDECEC]/80 p-4 text-sm shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <p className="text-xs font-semibold text-[#DC2626]">Cancelled</p>
          <p className="mt-1 font-bold text-[#0F172A]">{counts.cancelled}</p>
        </div>
      </div>

      {/* Search & phase tabs */}
      <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E8EDF5] bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by booking ref, user, or city..."
            className="w-full rounded-full border border-[#E8EDF5] bg-[#F1F5F9] py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
          />
        </div>
        <div className="inline-flex flex-wrap rounded-full border border-[#E8EDF5] bg-[#F7F9FC] p-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPhase(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                phase === key
                  ? 'bg-[#0B6FD0] text-white'
                  : 'text-[#64748B] hover:bg-white'
              }`}
            >
              {label} <span className="opacity-70">({counts[key]})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[20px] border border-[#E8EDF5] bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#64748B]">
            <Loader2 className="h-5 w-5 animate-spin text-[#0B6FD0]" />
            Loading bookings...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                <tr>
                  <th className="px-6 py-3.5">Booking Ref</th>
                  <th className="px-6 py-3.5">Customer</th>
                  <th className="px-6 py-3.5">Route & Date</th>
                  <th className="px-6 py-3.5">Passengers</th>
                  <th className="px-6 py-3.5">Amount</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EDF5]">
                {bookings.map((booking) => {
                  const isCancelling = cancellingId === booking.id;
                  const canCancel = booking.phase === 'upcoming';
                  const isExpanded = expanded.has(booking.id);

                  return (
                    <tr
                      key={booking.id}
                      className={
                        booking.phase === 'departed'
                          ? 'bg-[#F7F9FC] text-[#64748B]'
                          : 'hover:bg-[#F7F9FC]'
                      }
                    >
                      <td className="whitespace-nowrap px-6 py-4 font-bold text-[#0F172A]">
                        {booking.bookingRef}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-[#0F172A]">
                          {booking.userName}
                        </div>
                        <div className="text-xs text-[#94A3B8]">
                          {booking.userEmail}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#0F172A]">
                          {booking.origin} → {booking.destination}
                        </div>
                        <div className="text-xs text-[#94A3B8]">
                          {booking.travelDate} • {booking.departureTime} →{' '}
                          <ArrivalLabel
                            time={booking.arrivalTime}
                            offset={booking.arrivalDayOffset ?? 0}
                            travelDate={booking.travelDate}
                            showDate
                          />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          type="button"
                          onClick={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(booking.id)) next.delete(booking.id);
                              else next.add(booking.id);
                              return next;
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6FD0] hover:underline"
                        >
                          <Users className="h-3.5 w-3.5" />
                          {booking.passengerCount} seat
                          {booking.passengerCount === 1 ? '' : 's'}
                        </button>
                        {isExpanded && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-[#64748B]">
                            {booking.passengers.map((p) => (
                              <div key={p.seatNumber}>
                                {p.seatNumber}: {p.name}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 font-bold text-[#0F172A]">
                        ₹{booking.totalAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <BookingStatusChip booking={booking} />
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(booking)}
                            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 rounded-full border border-[#E8EDF5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F7F9FC]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Ticket
                          </button>
                          <button
                            type="button"
                            disabled={!canCancel || isCancelling}
                            title={canCancel ? undefined : 'Trip already departed'}
                            onClick={() => void handleCancel(booking.id)}
                            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 rounded-full border border-[#DC2626]/20 bg-[#FDECEC] px-3.5 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626]/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isCancelling ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5" />
                            )}
                            Cancel Ticket
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {bookings.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-10 text-center text-sm text-[#64748B]"
                    >
                      No {phase === 'all' ? '' : phase} bookings found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TicketModal
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
      />
    </div>
  );
}
