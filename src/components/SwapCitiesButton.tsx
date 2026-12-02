'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowUpDown } from 'lucide-react';

/** Round icon-only swap button shared by Home and /buses search forms. */
export default function SwapCitiesButton({
  onSwap,
  disabled = false,
  className = '',
}: {
  onSwap: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const handleClick = () => {
    if (disabled) return;
    setSpinning(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpinning(false), 300);
    onSwap();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-label="Swap origin and destination"
      title="Swap origin and destination"
      className={`flex h-12 w-12 shrink-0 items-center justify-center self-end rounded-full border border-[#E8EDF5] bg-white text-[#64748B] shadow-2xs transition-all hover:border-[#BBD9F5] hover:bg-[#EAF3FC] hover:text-[#0B6FD0] disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      <ArrowLeftRight
        className={`hidden h-4 w-4 transition-transform duration-300 sm:block ${
          spinning ? 'rotate-180' : ''
        }`}
      />
      <ArrowUpDown
        className={`h-4 w-4 transition-transform duration-300 sm:hidden ${
          spinning ? 'rotate-180' : ''
        }`}
      />
    </button>
  );
}
