'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  Bus,
  LayoutDashboard,
  Loader2,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { useAppState } from '@/context/AppStateContext';

const ADMIN_NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/buses', label: 'Buses & Schedules', icon: Bus },
  { href: '/admin/bookings', label: 'Bookings', icon: Ticket },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { currentUser, authLoading } = useAppState();

  if (authLoading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center gap-2 px-4 py-12 text-sm text-[#64748B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0B6FD0]" />
        Verifying administrator session...
      </div>
    );
  }

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-[24px] border border-[#E8EDF5] bg-white p-8 text-center shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF3FC] text-[#0B6FD0]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            {currentUser
              ? `You are currently signed in as ${currentUser.name} (${currentUser.role}). Sign in with an administrator account to manage users, schedules, and bookings.`
              : 'You are currently logged out. Please sign in with an administrator account to access the Admin Panel.'}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#0B6FD0] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(11,111,208,0.22)] hover:bg-[#095BAD]"
            >
              <LogIn className="h-4 w-4" />
              Sign In as Admin
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#E8EDF5] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F7F9FC]"
            >
              <ArrowLeft className="h-4 w-4" />
              Return to User Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
      {/* Sidebar */}
      <aside className="w-full shrink-0 lg:w-64">
        <div className="sticky top-22 rounded-[20px] border border-[#E8EDF5] bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
          <div className="mb-4 border-b border-[#E8EDF5] pb-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#0B6FD0]">
              <ShieldCheck className="h-4 w-4" />
              Admin Workspace
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Signed in as {currentUser.name}
            </p>
          </div>

          <nav className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#0B6FD0] text-white shadow-[0_6px_16px_rgba(11,111,208,0.22)]'
                      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-[#E8EDF5] pt-3">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-[14px] px-3.5 py-2 text-xs font-semibold text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to User Portal
            </Link>
          </div>
        </div>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
