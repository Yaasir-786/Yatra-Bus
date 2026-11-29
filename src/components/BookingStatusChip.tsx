import React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Booking, BookingPhase } from '@/types';

function formatDepartedAt(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export default function BookingStatusChip({
  booking,
  compact = false,
}: {
  booking: Booking;
  compact?: boolean;
}) {
  const phase: BookingPhase = booking.phase;
  const base = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold';
  if (phase === 'upcoming') {
    return (
      <span className={`${base} bg-indigo-100 text-indigo-700`}>
        <Clock className="h-3 w-3" /> Upcoming
      </span>
    );
  }
  if (phase === 'departed') {
    return (
      <span className={`${base} bg-slate-200 text-slate-700`}>
        <CheckCircle2 className="h-3 w-3" /> Departed
        {!compact && (
          <span className="font-normal">on {formatDepartedAt(booking.departureAt)}</span>
        )}
      </span>
    );
  }
  return (
    <span className={`${base} bg-rose-100 text-rose-700`}>
      <XCircle className="h-3 w-3" /> Cancelled
    </span>
  );
}
