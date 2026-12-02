'use client';

import React from 'react';
import { Disc } from 'lucide-react';
import { BusType } from '@/types';
import { SEAT_COLUMNS } from '@/lib/seats';

interface SeatMapProps {
  totalSeats: number;
  bookedSeats: string[];
  selectedSeats: string[];
  busType?: BusType;
  onToggleSeat: (seatNumber: string) => void;
}

export default function SeatMap({
  totalSeats,
  bookedSeats,
  selectedSeats,
  busType = 'AC',
  onToggleSeat,
}: SeatMapProps) {
  const rowCount = Math.ceil(totalSeats / 4);
  const bookedSet = new Set(bookedSeats);
  const selectedSet = new Set(selectedSeats);

  const rows = Array.from({ length: rowCount }, (_, rowIdx) => {
    const rowNum = rowIdx + 1;
    return SEAT_COLUMNS.map((col, colIdx) => {
      const seatIndex = rowIdx * 4 + colIdx;
      if (seatIndex >= totalSeats) return null;
      return `${rowNum}${col}`;
    });
  });

  const renderSeatButton = (seatLabel: string | null, key: string) => {
    if (!seatLabel) {
      return <div key={key} className="h-11 w-12" />;
    }

    const isBooked = bookedSet.has(seatLabel);
    const isSelected = selectedSet.has(seatLabel);
    const isSleeper = busType === 'Sleeper';

    return (
      <button
        key={seatLabel}
        type="button"
        disabled={isBooked}
        onClick={() => onToggleSeat(seatLabel)}
        aria-label={`Seat ${seatLabel} ${
          isBooked ? 'booked' : isSelected ? 'selected' : 'available'
        }`}
        className={`relative flex ${
          isSleeper ? 'h-14 w-12' : 'h-11 w-12'
        } flex-col items-center justify-center rounded-[10px] text-xs font-semibold transition-all ${
          isBooked
            ? 'cursor-not-allowed border border-[#E2E8F0] bg-[#E2E8F0] text-[#94A3B8]'
            : isSelected
            ? 'border-[1.5px] border-[#0B6FD0] bg-[#0B6FD0] text-white shadow-sm ring-2 ring-[#BBD9F5]'
            : 'border-[1.5px] border-[#0B6FD0] bg-white text-[#0B6FD0] hover:bg-[#EAF3FC]'
        }`}
      >
        <span>{seatLabel}</span>
        {isSleeper && (
          <span
            className={`mt-0.5 h-1 w-5 rounded-full ${
              isBooked
                ? 'bg-[#CBD5E1]'
                : isSelected
                ? 'bg-[#BBD9F5]'
                : 'bg-[#0B6FD0]/40'
            }`}
          />
        )}
      </button>
    );
  };

  return (
    <div className="rounded-[20px] border border-[#E8EDF5] bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
      {/* Legend */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E8EDF5] pb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#64748B]">
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-[5px] border-[1.5px] border-[#0B6FD0] bg-white" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-[5px] border border-[#0B6FD0] bg-[#0B6FD0]" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-[5px] border border-[#CBD5E1] bg-[#E2E8F0]" />
            <span>Booked</span>
          </div>
        </div>
        <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#64748B]">
          2×2 {busType} Layout
        </span>
      </div>

      {/* Bus Deck Frame */}
      <div className="mx-auto max-w-xs rounded-2xl border border-[#E8EDF5] bg-[#F7F9FC] p-4">
        {/* Driver Cabin */}
        <div className="mb-4 flex items-center justify-between border-b border-dashed border-[#CBD5E1] pb-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
            Front Entry
          </span>
          <div className="flex items-center gap-1.5 rounded-full bg-[#E2E8F0]/80 px-3 py-1 text-xs font-medium text-[#64748B]">
            <Disc className="h-4 w-4 text-[#0F172A]" />
            <span>Driver</span>
          </div>
        </div>

        {/* 2x2 Seat Grid */}
        <div className="space-y-2.5">
          {rows.map((rowSeats, rowIndex) => (
            <div key={rowIndex} className="flex items-center justify-between gap-2">
              {/* Left Pair (A, B) */}
              <div className="flex gap-2">
                {renderSeatButton(rowSeats[0], `empty-${rowIndex}-0`)}
                {renderSeatButton(rowSeats[1], `empty-${rowIndex}-1`)}
              </div>

              {/* Center Aisle */}
              <div className="w-6 text-center text-[10px] font-medium text-[#94A3B8]">
                {rowIndex + 1}
              </div>

              {/* Right Pair (C, D) */}
              <div className="flex gap-2">
                {renderSeatButton(rowSeats[2], `empty-${rowIndex}-2`)}
                {renderSeatButton(rowSeats[3], `empty-${rowIndex}-3`)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
