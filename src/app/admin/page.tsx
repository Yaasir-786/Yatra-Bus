'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Bus,
  IndianRupee,
  Loader2,
  Sparkles,
  UserX,
  Users,
  X,
} from 'lucide-react';
import BookingStatusChip from '@/components/BookingStatusChip';
import { parseApiResponse } from '@/lib/client-api';
import { AdminStats } from '@/types';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [insights, setInsights] = useState<string | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [recentTab, setRecentTab] = useState<'upcoming' | 'departed'>(
    'upcoming'
  );

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/stats', {
        credentials: 'include',
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<AdminStats>(res);
      if (!ok) {
        setError(data.error ?? 'Failed to load dashboard statistics.');
        return;
      }
      setStats(data);
    } catch {
      setError('Network error while loading dashboard stats.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    if (!insightsLoading) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [insightsLoading]);

  const cancelInsights = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleGenerateInsights = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 60000);
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const res = await fetch('/api/ai/admin-insights', {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
      });
      const { ok, data } = await parseApiResponse<{
        insights?: string;
        aiUnavailable?: boolean;
        aiError?: string;
      }>(res);
      if (!ok || !data.insights) {
        setInsightsError(
          data.error ?? 'Could not generate AI operational insights.'
        );
        return;
      }
      setInsights(data.insights);
      setAiUnavailable(Boolean(data.aiUnavailable));
      if (data.aiUnavailable && data.aiError) setInsightsError(data.aiError);
    } catch {
      setInsightsError(
        'Insights request timed out after 60 seconds or was cancelled. Please try again.'
      );
    } finally {
      clearTimeout(timeoutId);
      abortRef.current = null;
      setInsightsLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-[20px] border border-[#E8EDF5] bg-white p-12 text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0B6FD0]" />
        Loading dashboard metrics...
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex items-start gap-2 rounded-[20px] border border-[#DC2626]/20 bg-[#FDECEC] p-5 text-sm text-[#DC2626]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{error ?? 'Could not load dashboard metrics.'}</span>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      sub: `${stats.totalUsers - stats.blockedUsers} active accounts`,
      icon: Users,
      tone: 'bg-[#EAF3FC] text-[#0B6FD0]',
      href: '/admin/users',
    },
    {
      label: 'Blocked Users',
      value: stats.blockedUsers,
      sub: 'Restricted from booking',
      icon: UserX,
      tone: 'bg-[#FDECEC] text-[#DC2626]',
      href: '/admin/users',
    },
    {
      label: 'Active Schedules',
      value: stats.activeSchedules,
      sub: 'Across Indian corridors',
      icon: Bus,
      tone: 'bg-[#EAF3FC] text-[#0B6FD0]',
      href: '/admin/buses',
    },
    {
      label: 'Total Revenue',
      value: `₹${stats.totalRevenue.toLocaleString('en-IN')}`,
      sub: 'Confirmed ticket sales',
      icon: IndianRupee,
      tone: 'bg-[#E8F7EE] text-[#16A34A]',
      href: '/admin/bookings',
    },
    {
      label: 'Upcoming passengers',
      value: stats.upcomingPassengers,
      sub: `${stats.upcomingBookings} upcoming bookings`,
      icon: Users,
      tone: 'bg-[#EAF3FC] text-[#0B6FD0]',
      href: '/admin/bookings',
    },
    {
      label: 'Departed passengers',
      value: stats.departedPassengers,
      sub: `${stats.departedBookings} completed bookings`,
      icon: Bus,
      tone: 'bg-[#F1F5F9] text-[#64748B]',
      href: '/admin/bookings',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Live overview of users, schedules, and ticket revenue
        </p>
      </div>

      {/* 6 KPI Cards */}
      <div className="kpi-row">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="rounded-[16px] border border-[#E8EDF5] bg-white px-[18px] py-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition-all hover:border-[#BBD9F5] hover:shadow-[0_10px_28px_rgba(11,111,208,0.1)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  title={kpi.label}
                  className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]"
                >
                  {kpi.label}
                </span>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${kpi.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-1.5 whitespace-nowrap text-[26px] font-bold leading-[1.1] text-[#0F172A]">
                {kpi.value}
              </div>
              <div
                title={kpi.sub}
                className="mt-0.5 text-[12px] text-[#64748B]"
              >
                {kpi.sub}
              </div>
            </Link>
          );
        })}
      </div>

      {/* AI Operations Insights Card */}
      <div className="!mt-4 rounded-[20px] border border-[#BBD9F5] bg-[#EAF3FC]/75 p-5 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B6FD0] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                AI Operations Insights
              </h2>
              <p className="text-xs text-[#64748B]">
                Analyze live route occupancy, revenue, and cancellation risk via
                Gemini
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {insightsLoading && (
              <button
                type="button"
                onClick={cancelInsights}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F7F9FC]"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={insightsLoading}
              onClick={() => void handleGenerateInsights()}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 rounded-full bg-[#0B6FD0] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(11,111,208,0.22)] transition-colors hover:bg-[#095BAD] disabled:opacity-60"
            >
              {insightsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {insightsLoading
                ? `Analyzing... ${elapsed}s`
                : 'Generate AI Insights'}
            </button>
          </div>
        </div>

        {insightsError && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-3.5 text-xs text-[#DC2626]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{insightsError}</span>
          </div>
        )}

        {insights && (
          <div className="mt-4 whitespace-pre-wrap rounded-2xl border border-[#BBD9F5] bg-white p-4 text-xs leading-relaxed text-[#0F172A]">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#0B6FD0]">
              {aiUnavailable ? 'Quick summary (AI unavailable)' : 'AI generated'}
            </p>
            {insights}
          </div>
        )}
      </div>

      {/* Recent Bookings */}
      <div className="overflow-hidden rounded-[20px] border border-[#E8EDF5] bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between border-b border-[#E8EDF5] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Recent Bookings
            </h2>
            <div className="mt-2 inline-flex rounded-full border border-[#E8EDF5] bg-[#F7F9FC] p-1">
              {(['upcoming', 'departed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRecentTab(tab)}
                  className={`rounded-full px-3.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    recentTab === tab
                      ? 'bg-[#0B6FD0] text-white'
                      : 'text-[#64748B] hover:bg-white'
                  }`}
                >
                  {tab} (
                  {tab === 'upcoming'
                    ? stats.upcomingBookings
                    : stats.departedBookings}
                  )
                </button>
              ))}
            </div>
          </div>
          <Link
            href="/admin/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6FD0] hover:text-[#095BAD]"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
              <tr>
                <th className="px-6 py-3">Booking Ref</th>
                <th className="px-6 py-3">Passenger / User</th>
                <th className="px-6 py-3">Route & Coach</th>
                <th className="px-6 py-3">Seats</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EDF5]">
              {(recentTab === 'upcoming'
                ? stats.recentBookings
                : stats.recentDepartedBookings
              ).map((booking) => {
                return (
                  <tr
                    key={booking.id}
                    className={
                      booking.phase === 'departed'
                        ? 'bg-[#F7F9FC] text-[#64748B]'
                        : 'hover:bg-[#F7F9FC]'
                    }
                  >
                    <td className="whitespace-nowrap px-6 py-3.5 font-semibold text-[#0F172A]">
                      {booking.bookingRef}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-[#0F172A]">
                        {booking.userName}
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        {booking.userEmail}
                      </div>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-[#0F172A]">
                        {booking.origin} → {booking.destination}
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        {booking.busName}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-xs font-semibold text-[#0B6FD0]">
                      {booking.passengers.map((p) => p.seatNumber).join(', ')}
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-[#0F172A]">
                      ₹{booking.totalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-3.5">
                      <BookingStatusChip booking={booking} />
                    </td>
                  </tr>
                );
              })}

              {(recentTab === 'upcoming'
                ? stats.recentBookings
                : stats.recentDepartedBookings
              ).length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-sm text-[#64748B]"
                  >
                    No bookings recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
