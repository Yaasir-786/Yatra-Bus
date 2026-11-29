import React from 'react';
import { addDaysIST } from '@/lib/date-ist';

/** Arrival time with a +N badge and (optionally) the computed arrival date. */
export default function ArrivalLabel({
  time,
  offset = 0,
  travelDate,
  showDate = false,
}: {
  time?: string;
  offset?: number;
  travelDate?: string;
  showDate?: boolean;
}) {
  return (
    <span className="inline-flex items-baseline gap-1">
      {time || '—'}
      {offset > 0 && (
        <sup className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-bold leading-none text-amber-700">
          +{offset}
        </sup>
      )}
      {showDate && travelDate && offset > 0 && (
        <span className="text-[10px] text-slate-400">
          {addDaysIST(travelDate, offset)}
        </span>
      )}
    </span>
  );
}
