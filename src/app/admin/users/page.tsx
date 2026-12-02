'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { parseApiResponse } from '@/lib/client-api';
import { User } from '@/types';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>(
    'all'
  );

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        credentials: 'include',
        cache: 'no-store',
      });
      const { ok, data } = await parseApiResponse<{ users: User[] }>(res);
      if (!ok) {
        setError(data.error ?? 'Failed to load users.');
        return;
      }
      setUsers(data.users ?? []);
    } catch {
      setError('Network error while loading users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleToggleStatus = async (userId: string) => {
    setTogglingId(userId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        credentials: 'include',
      });
      const { ok, data } = await parseApiResponse<{ user: User }>(res);
      if (!ok || !data.user) {
        setError(data.error ?? 'Failed to update user status.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...data.user!, bookingCount: u.bookingCount } : u
        )
      );
    } catch {
      setError('Network error while updating user status.');
    } finally {
      setTogglingId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          User Management
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Inspect registered passengers and block or unblock accounts in
          real time
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#DC2626]/20 bg-[#FDECEC] p-3.5 text-xs font-medium text-[#DC2626]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E8EDF5] bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or phone..."
            className="w-full rounded-full border border-[#E8EDF5] bg-[#F1F5F9] py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#0B6FD0] focus:bg-white focus:ring-2 focus:ring-[#BBD9F5] focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-full border border-[#E8EDF5] bg-[#F7F9FC] p-1">
          {(['all', 'active', 'blocked'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-[#0B6FD0] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-[20px] border border-[#E8EDF5] bg-white shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-[#64748B]">
            <Loader2 className="h-5 w-5 animate-spin text-[#0B6FD0]" />
            Loading users...
          </div>
        ) : (
          <div className="overflow-hidden">
            <table className="w-full table-fixed border-collapse text-left text-[13px] max-md:text-[12px]">
              <colgroup>
                <col style={{ width: '24%' }} />
                <col style={{ width: '17%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '15%' }} />
              </colgroup>
              <thead className="bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
                <tr>
                  <th className="py-[14px] pl-[18px] pr-3">User</th>
                  <th className="px-3 py-[14px]">Phone</th>
                  <th className="px-3 py-[14px]">Role</th>
                  <th className="px-3 py-[14px]">Bookings</th>
                  <th className="px-3 py-[14px]">Status</th>
                  <th className="px-3 py-[14px]">Joined</th>
                  <th className="py-[14px] pl-3 pr-[18px] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EDF5]">
                {filteredUsers.map((user) => {
                  const isBlocked = user.status === 'blocked';
                  const isAdmin = user.role === 'admin';
                  const isBusy = togglingId === user.id;

                  return (
                    <tr key={user.id} className="hover:bg-[#F7F9FC]">
                      <td className="py-[14px] pl-[18px] pr-3">
                        <div className="text-[14px] font-bold text-[#0F172A]">
                          {user.name}
                        </div>
                        <div className="break-all text-[12px] text-[#64748B]">
                          {user.email}
                        </div>
                      </td>
                      <td className="whitespace-normal break-words px-3 py-[14px] text-[13px] font-medium text-[#64748B] max-md:text-[12px]">
                        {user.phone}
                      </td>
                      <td className="px-3 py-[14px]">
                        <span
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-[10px] py-1 text-[12px] font-semibold ${
                            isAdmin
                              ? 'bg-[#EAF3FC] text-[#0B6FD0]'
                              : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}
                        >
                          {isAdmin && <ShieldCheck className="h-3 w-3" />}
                          {user.role.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-3 py-[14px] text-[13px] font-semibold text-[#0F172A] max-md:text-[12px]">
                        {user.bookingCount ?? 0}
                      </td>
                      <td className="px-3 py-[14px]">
                        <span
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-[10px] py-1 text-[12px] font-semibold ${
                            isBlocked
                              ? 'bg-[#FDECEC] text-[#DC2626]'
                              : 'bg-[#E8F7EE] text-[#16A34A]'
                          }`}
                        >
                          {isBlocked ? (
                            <UserX className="h-3 w-3" />
                          ) : (
                            <UserCheck className="h-3 w-3" />
                          )}
                          {isBlocked ? 'Blocked' : 'Active'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-[14px] text-[13px] text-[#64748B] max-md:text-[12px]">
                        {new Date(user.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-[14px] pl-3 pr-[18px] text-right">
                        {isAdmin ? (
                          <span className="whitespace-nowrap text-[12px] font-medium text-[#94A3B8]">
                            Protected Admin
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(user.id)}
                            className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors disabled:opacity-60 ${
                              isBlocked
                                ? 'border border-[#16A34A]/20 bg-[#E8F7EE] text-[#16A34A] hover:bg-[#16A34A]/15'
                                : 'border border-[#DC2626]/20 bg-[#FDECEC] text-[#DC2626] hover:bg-[#DC2626]/10'
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isBlocked ? (
                              <UserCheck className="h-3.5 w-3.5" />
                            ) : (
                              <UserX className="h-3.5 w-3.5" />
                            )}
                            {isBlocked ? 'Unblock' : 'Block'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-10 text-center text-sm text-[#64748B]"
                    >
                      No users match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
