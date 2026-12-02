'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldAlert, UserX } from 'lucide-react';
import { useAppState } from '@/context/AppStateContext';

export default function BlockedPage() {
  const { currentUser, lastBlockedUser, logoutUser } = useAppState();

  const affectedUser =
    currentUser?.status === 'blocked' ? currentUser : lastBlockedUser;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-[24px] border border-[#DC2626]/20 bg-white p-8 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#FDECEC] text-[#DC2626]">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-3 py-1 text-xs font-semibold text-[#DC2626]">
          <UserX className="h-3.5 w-3.5" />
          Account Suspended
        </span>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A]">
          Access Restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
          Your account has been blocked by an administrator in MongoDB. While
          suspended, booking tickets and accessing protected services are
          disabled.
        </p>

        {affectedUser && (
          <div className="mt-6 rounded-2xl border border-[#E8EDF5] bg-[#F7F9FC] p-4 text-left text-sm">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
              Affected Account
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  {affectedUser.name}
                </div>
                <div className="text-xs text-[#64748B]">
                  {affectedUser.email}
                </div>
              </div>
              <span className="rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-xs font-semibold text-[#DC2626]">
                Blocked
              </span>
            </div>
          </div>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => void logoutUser()}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Login
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[#E8EDF5] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F7F9FC]"
          >
            Browse Schedules
          </Link>
        </div>
      </div>
    </div>
  );
}
