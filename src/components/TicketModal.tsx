'use client';

import React from 'react';
import {
  ArrowRight,
  Bus as BusIcon,
  Calendar,
  CheckCircle2,
  Clock,
  Printer,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import ArrivalLabel from '@/components/ArrivalLabel';
import { Booking } from '@/types';

interface TicketModalProps {
  booking: Booking | null;
  onClose: () => void;
}

export default function TicketModal({ booking, onClose }: TicketModalProps) {
  if (!booking) return null;

  const isConfirmed = booking.status === 'confirmed';
  const phaseLabel =
    booking.phase === 'upcoming'
      ? 'Upcoming'
      : booking.phase === 'departed'
      ? 'Departed'
      : 'Cancelled';
  const unitFare = Math.round(
    booking.totalAmount / Math.max(booking.passengers.length, 1)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-900/50 p-4 backdrop-blur-xs sm:p-6 print:static print:overflow-visible print:bg-transparent print:p-0">
      <div className="relative flex max-h-[calc(100dvh-32px)] w-full max-w-[560px] flex-col overflow-hidden rounded-[24px] border border-[#E8EDF5] bg-white shadow-[0_24px_60px_rgba(15,23,42,0.18)] sm:max-h-[calc(100vh-48px)] print:max-h-none print:max-w-none print:overflow-visible print:border-slate-300 print:shadow-none">
        {/* Top Header */}
        <div
          className={`flex shrink-0 items-center justify-between px-5 py-3.5 text-white ${
            isConfirmed ? 'bg-[#0B6FD0]' : 'bg-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Ticket className="h-5 w-5" />
            <div>
              <h2 className="text-[18px] leading-snug font-bold">YatraBus E-Ticket</h2>
              <p className="text-[13px] text-white/80">Ref: {booking.bookingRef}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                isConfirmed
                  ? 'bg-white/20 text-white'
                  : 'bg-[#FDECEC]/25 text-white'
              }`}
            >
              {isConfirmed ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              {phaseLabel}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              aria-label="Close ticket modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Status banner */}
        <div
          className={`flex shrink-0 items-center justify-between px-5 py-2 text-[13px] font-semibold ${
            booking.phase === 'upcoming'
              ? 'bg-[#EAF3FC] text-[#0B6FD0]'
              : booking.phase === 'departed'
              ? 'bg-[#F1F5F9] text-[#64748B]'
              : 'bg-[#FDECEC] text-[#DC2626]'
          }`}
        >
          <span>
            {booking.phase === 'upcoming'
              ? `Upcoming - departs ${new Date(booking.departureAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}`
              : booking.phase === 'departed'
              ? `Departed - ${new Date(booking.departureAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}`
              : 'Cancelled'}
          </span>
          {booking.phase === 'departed' && (
            <span className="rounded-full border border-[#CBD5E1] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.06em]">
              COMPLETED / DEPARTED
            </span>
          )}
        </div>

        {/* Ticket Body */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 [scrollbar-width:thin] print:overflow-visible">
          {/* Route & Schedule Info */}
          <div className="rounded-2xl border border-[#E8EDF5] bg-[#F7F9FC] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[20px] leading-tight font-bold text-[#0F172A]">
                <span>{booking.origin}</span>
                <ArrowRight className="h-4 w-4 text-[#0B6FD0]" />
                <span>{booking.destination}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0F172A] shadow-2xs ring-1 ring-[#E8EDF5]">
                <BusIcon className="h-3.5 w-3.5 text-[#0B6FD0]" />
                {booking.busName}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-[13px] text-[#64748B] sm:grid-cols-3">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>{booking.travelDate}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>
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
              <div className="col-span-2 sm:col-span-1">
                Bus No:{' '}
                <span className="font-semibold text-[#0F172A]">
                  {booking.busNumber}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[13px] text-[#64748B]">
              Account:{' '}
              <span className="font-semibold text-[#0F172A]">
                {booking.userName} ({booking.userEmail})
              </span>
            </p>
          </div>

          {/* Passengers */}
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
              Passenger & Seat Details
            </h3>
            <div className="overflow-hidden rounded-2xl border border-[#E8EDF5] bg-white">
              <table className="w-full text-left text-[14px]">
                <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                  <tr>
                    <th className="px-3.5 py-2">Passenger</th>
                    <th className="px-3.5 py-2">Age / Gender</th>
                    <th className="px-3.5 py-2 text-right">Seat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EDF5]">
                  {booking.passengers.map((p) => (
                    <tr key={p.seatNumber}>
                      <td className="px-3.5 py-2.5 font-semibold text-[#0F172A]">
                        {p.name}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#64748B]">
                        {p.age} yrs • {p.gender}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <span className="inline-block rounded-full bg-[#EAF3FC] px-2.5 py-0.5 text-xs font-bold text-[#0B6FD0]">
                          {p.seatNumber}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Fare Breakdown */}
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F9FC] px-4 py-3.5 text-[14px]">
            <div className="flex items-center justify-between text-[#64748B]">
              <span>
                Base Fare (₹{unitFare} × {booking.passengers.length} seat
                {booking.passengers.length > 1 ? 's' : ''})
              </span>
              <span className="font-medium text-[#0F172A]">₹{booking.totalAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[#64748B]">
              <span>Convenience Fee</span>
              <span className="font-semibold text-[#16A34A]">Free</span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#E8EDF5] pt-2 text-[17px] font-bold text-[#0F172A]">
              <span>Total Paid</span>
              <span>₹{booking.totalAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#E8EDF5] bg-[#F7F9FC] px-5 py-3">
          <span className="text-xs text-[#94A3B8]">
            Booked on {new Date(booking.bookedAt).toLocaleDateString('en-IN')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 text-[14px] font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <Printer className="h-4 w-4" />
              Print Ticket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center rounded-full bg-[#0B6FD0] px-5 text-[14px] font-semibold text-white hover:bg-[#095BAD]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
