"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bus,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Ticket,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";

export default function Navbar() {
  const pathname = usePathname();
  const { currentUser, authLoading, logoutUser } = useAppState();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/buses", label: "Search Buses" },
    { href: "/my-bookings", label: "My Bookings" },
    ...(currentUser?.role === "admin"
      ? [{ href: "/admin", label: "Admin" }]
      : []),
  ];

  const isActiveLink = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8EDF5] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#0F172A] transition-opacity hover:opacity-90">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B6FD0] text-white shadow-sm">
              <Bus className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-[#0F172A]">
                YatraBus
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0B6FD0]">
                Express Booking
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1.5 md:flex">
            {navLinks.map((link) => {
              const active = isActiveLink(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[#EAF3FC] text-[#0B6FD0]"
                      : "text-[#0F172A] hover:bg-[#F1F5F9] hover:text-[#0B6FD0]"
                  }`}>
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="hidden items-center gap-3 md:flex">
          {authLoading ? (
            <div className="inline-flex items-center gap-2 rounded-full bg-[#F1F5F9] px-3.5 py-1.5 text-xs font-medium text-[#64748B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B6FD0]" />
              Checking session...
            </div>
          ) : currentUser ? (
            <div className="flex items-center gap-3 border-l border-[#E8EDF5] pl-3">
              <div className="text-right leading-tight">
                <div className="text-sm font-semibold text-[#0F172A]">
                  {currentUser.name}
                </div>
                <div className="flex items-center justify-end gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                      currentUser.role === "admin"
                        ? "bg-[#EAF3FC] text-[#0B6FD0]"
                        : "bg-[#F1F5F9] text-[#64748B]"
                    }`}>
                    {currentUser.role === "admin" ? (
                      <ShieldCheck className="h-3 w-3" />
                    ) : (
                      <Ticket className="h-3 w-3" />
                    )}
                    {currentUser.role === "admin" ? "Admin" : "User"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                      currentUser.status === "active"
                        ? "bg-[#E8F7EE] text-[#16A34A]"
                        : "bg-[#FDECEC] text-[#DC2626]"
                    }`}>
                    {currentUser.status === "active" ? (
                      <UserCheck className="h-3 w-3" />
                    ) : (
                      <UserX className="h-3 w-3" />
                    )}
                    {currentUser.status === "active" ? "Active" : "Blocked"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void logoutUser()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F7F9FC]">
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 border-l border-[#E8EDF5] pl-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F7F9FC]">
                <LogIn className="h-3.5 w-3.5" />
                Login
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0B6FD0] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(11,111,208,0.2)] transition-colors hover:bg-[#095BAD]">
                <UserPlus className="h-3.5 w-3.5" />
                Register
              </Link>
            </div>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2 text-[#64748B] hover:bg-[#F1F5F9] md:hidden"
          aria-label="Toggle navigation menu">
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E8EDF5] bg-white px-4 py-4 md:hidden">
          <div className="space-y-1">
            {navLinks.map((link) => {
              const active = isActiveLink(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block rounded-full px-4 py-2.5 text-sm font-semibold ${
                    active
                      ? "bg-[#EAF3FC] text-[#0B6FD0]"
                      : "text-[#0F172A] hover:bg-[#F1F5F9]"
                  }`}>
                  {link.label}
                </Link>
              );
            })}
          </div>

          <div className="mt-4 border-t border-[#E8EDF5] pt-4">
            {authLoading ? (
              <div className="text-xs text-[#64748B]">Checking session...</div>
            ) : currentUser ? (
              <div className="flex items-center justify-between rounded-2xl bg-[#F7F9FC] p-3">
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {currentUser.name}
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {currentUser.role.toUpperCase()} •{" "}
                    {currentUser.status.toUpperCase()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void logoutUser();
                    setMobileMenuOpen(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A]">
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-[#E8EDF5] bg-white py-2 text-center text-xs font-semibold text-[#0F172A]">
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#0B6FD0] py-2 text-center text-xs font-semibold text-white">
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
