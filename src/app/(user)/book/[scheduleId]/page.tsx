'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import ArrivalLabel from '@/components/ArrivalLabel';
import SeatMap from '@/components/SeatMap';
import { useAppState } from '@/context/AppStateContext';
import { parseApiResponse } from '@/lib/client-api';
import { isScheduleInPastIST } from '@/lib/date-ist';
import { Bus, Passenger, PassengerGender, Schedule } from '@/types';

interface PassengerDraft {
  name: string;
  age: string;
  gender: PassengerGender;
}

export default function BookSchedulePage() {
  const params = useParams<{ scheduleId: string }>();
  const router = useRouter();
  const { currentUser, authLoading, bookSeats } = useAppState();

  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [bus, setBus] = useState<Bus | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [passengerDrafts, setPassengerDrafts] = useState<
    Record<string, PassengerDraft>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoadingSchedule(true);
    try {
      const res = await fetch(`/api/schedules/${params.scheduleId}`, {
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<{
        schedule: Schedule;
        bus: Bus | null;
      }>(res);
      if (ok && data.schedule) {
        setSchedule(data.schedule);
        setBus(data.bus ?? null);
      } else {
        setSchedule(null);
      }
    } catch {
      setSchedule(null);
    } finally {
      setLoadingSchedule(false);
    }
  }, [params.scheduleId]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  useEffect(() => {
    if (authLoading) return;
    if (!currentUser) {
      router.replace('/login');
      return;
    }
    if (currentUser.status === 'blocked') {
      router.replace('/blocked');
    }
  }, [authLoading, currentUser, router]);

  if (authLoading || !currentUser || currentUser.status === 'blocked') {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 px-4 py-16 text-sm text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0B6FD0]" />
        Verifying session...
      </div>
    );
  }

  if (loadingSchedule) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center gap-2 px-4 py-16 text-sm text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0B6FD0]" />
        Loading live seat map from MongoDB...
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-8 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <BusIcon className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h1 className="mt-3 text-lg font-bold text-[#0F172A]">
            Schedule not found
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            This bus schedule may have been removed or is no longer active.
          </p>
          <Link
            href="/buses"
            className="mt-5 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0B6FD0] px-5 py-2 text-sm font-semibold text-white hover:bg-[#095BAD]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Bus Search
          </Link>
        </div>
      </div>
    );
  }

  const departed = isScheduleInPastIST(
    schedule.travelDate,
    schedule.departureTime
  );

  const handleToggleSeat = (seatNumber: string) => {
    if (departed) return;
    setError(null);
    setSelectedSeats((prev) => {
      if (prev.includes(seatNumber)) {
        return prev.filter((s) => s !== seatNumber);
      }
      if (prev.length >= 6) {
        setError('You can book a maximum of 6 seats per transaction.');
        return prev;
      }
      const next = [...prev, seatNumber];
      setPassengerDrafts((drafts) => {
        if (drafts[seatNumber]) return drafts;
        return {
          ...drafts,
          [seatNumber]: {
            name: prev.length === 0 ? currentUser.name : '',
            age: '26',
            gender: 'Male',
          },
        };
      });
      return next;
    });
  };

  const updateDraft = (
    seatNumber: string,
    field: keyof PassengerDraft,
    value: string
  ) => {
    setPassengerDrafts((prev) => ({
      ...prev,
      [seatNumber]: {
        ...(prev[seatNumber] ?? { name: '', age: '26', gender: 'Male' }),
        [field]: value,
      },
    }));
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (departed) {
      setError('This trip has already departed. Booking is closed.');
      return;
    }
    if (selectedSeats.length === 0) {
      setError('Please select at least one seat from the seat map.');
      return;
    }

    const passengers: Passenger[] = [];
    for (const seat of selectedSeats) {
      const draft = passengerDrafts[seat];
      if (!draft || !draft.name.trim()) {
        setError(`Please enter the passenger name for seat ${seat}.`);
        return;
      }
      const parsedAge = Number.parseInt(draft.age, 10);
      if (Number.isNaN(parsedAge) || parsedAge < 1 || parsedAge > 110) {
        setError(`Please enter a valid age (1–110) for seat ${seat}.`);
        return;
      }
      passengers.push({
        name: draft.name.trim(),
        age: parsedAge,
        gender: draft.gender,
        seatNumber: seat,
      });
    }

    setSubmitting(true);
    const result = await bookSeats(schedule.id, passengers);
    setSubmitting(false);

    if (!result.success) {
      if (result.redirectTo) {
        router.push(result.redirectTo);
        return;
      }
      setError(result.error ?? 'Could not complete booking.');
      await loadSchedule();
      setSelectedSeats([]);
      return;
    }

    router.push(
      `/my-bookings?booked=${encodeURIComponent(
        result.booking?.bookingRef ?? ''
      )}`
    );
  };

  const totalAmount = selectedSeats.length * schedule.fare;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/buses"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0B6FD0]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Buses
      </Link>

      {/* Schedule Banner */}
      <div className="mt-4 rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                {schedule.busName}
              </h1>
              <span className="rounded-full bg-[#EAF3FC] px-2.5 py-0.5 text-xs font-semibold text-[#0B6FD0]">
                {schedule.busType}
              </span>
              <span className="text-xs text-[#94A3B8]">
                {schedule.busNumber}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-[#64748B]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                {schedule.origin}
                <ArrowRight className="h-3.5 w-3.5 text-[#0B6FD0]" />
                {schedule.destination}
              </span>
              <span className="inline-flex items-center gap-1 text-xs">
                <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                {schedule.travelDate}
              </span>
              <span className="inline-flex items-center gap-1 text-xs">
                <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                {schedule.departureTime} →{' '}
                <ArrivalLabel
                  time={schedule.arrivalTime}
                  offset={schedule.arrivalDayOffset ?? 0}
                  travelDate={schedule.travelDate}
                  showDate
                />{' '}
                ({schedule.duration})
              </span>
            </div>
            {bus && bus.amenities.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {bus.amenities.map((a) => (
                  <span
                    key={a}
                    className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="sm:text-right">
            <div className="text-xs text-[#64748B]">Fare per seat</div>
            <div className="text-2xl font-extrabold text-[#0B6FD0]">
              ₹{schedule.fare}
            </div>
          </div>
        </div>
      </div>

      {departed && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-4 text-sm font-medium text-[#DC2626]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This trip has already departed. Booking is closed for this schedule.
            Please choose a later trip.
          </span>
        </div>
      )}

      {/* Seat Map + Checkout Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
            1. Select Seats
          </h2>
          <div className={departed ? 'pointer-events-none opacity-50' : ''}>
            <SeatMap
              totalSeats={schedule.totalSeats}
              bookedSeats={schedule.bookedSeats}
              selectedSeats={selectedSeats}
              busType={schedule.busType}
              onToggleSeat={handleToggleSeat}
            />
          </div>
        </div>

        <form
          onSubmit={(e) => void handleConfirmBooking(e)}
          className="space-y-5 lg:col-span-7"
        >
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
            2. Passenger Details & Checkout
          </h2>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-3.5 text-xs font-medium text-[#DC2626]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {selectedSeats.length === 0 ? (
            <div className="rounded-[20px] border border-dashed border-[#CBD5E1] bg-[#F1F5F9]/70 p-8 text-center text-sm text-[#64748B]">
              Click any green seat on the left to add passenger details and
              proceed to checkout.
            </div>
          ) : (
            <div className="space-y-3">
              {selectedSeats.map((seat) => {
                const draft = passengerDrafts[seat] ?? {
                  name: '',
                  age: '26',
                  gender: 'Male' as PassengerGender,
                };
                return (
                  <div
                    key={seat}
                    className="rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3FC] px-3 py-1 text-xs font-bold text-[#0B6FD0]">
                        Seat {seat}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleSeat(seat)}
                        className="text-xs font-semibold text-[#DC2626] hover:underline"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                          Passenger Name
                        </label>
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) =>
                            updateDraft(seat, 'name', e.target.value)
                          }
                          placeholder="Full name"
                          className="w-full rounded-[14px] border border-[#E8EDF5] bg-[#F1F5F9] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                          Age
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={110}
                          value={draft.age}
                          onChange={(e) =>
                            updateDraft(seat, 'age', e.target.value)
                          }
                          className="w-full rounded-[14px] border border-[#E8EDF5] bg-[#F1F5F9] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                          Gender
                        </label>
                        <select
                          value={draft.gender}
                          onChange={(e) =>
                            updateDraft(seat, 'gender', e.target.value)
                          }
                          className="w-full rounded-[14px] border border-[#E8EDF5] bg-[#F1F5F9] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Fare Summary */}
          <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <h3 className="text-sm font-bold text-[#0F172A]">Fare Summary</h3>
            <div className="mt-3 space-y-2 text-sm text-[#64748B]">
              <div className="flex justify-between">
                <span>Selected Seats</span>
                <span className="font-semibold text-[#0F172A]">
                  {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>
                  Base Fare (₹{schedule.fare} × {selectedSeats.length})
                </span>
                <span className="font-semibold text-[#0F172A]">₹{totalAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span>Platform & Convenience Fee</span>
                <span className="font-semibold text-[#16A34A]">₹0 (Free)</span>
              </div>
              <div className="flex justify-between border-t border-[#E8EDF5] pt-3 text-base font-extrabold text-[#0F172A]">
                <span>Total Payable</span>
                <span className="text-lg text-[#0B6FD0]">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={departed || selectedSeats.length === 0 || submitting}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#0B6FD0] px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(11,111,208,0.22)] transition-colors hover:bg-[#095BAD] disabled:cursor-not-allowed disabled:bg-[#EAF3FC] disabled:text-[#94A3B8] disabled:shadow-none"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {submitting ? 'Confirming Seats...' : 'Confirm Booking'}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
              Atomic MongoDB booking • Free seat release on cancellation
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
