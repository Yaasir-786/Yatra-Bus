import { addDaysIST, getNowIST, getTodayIST, getWeekdayIST } from '@/lib/date-ist';
import { Booking, BookingPhase, DayOfWeek } from '@/types';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** 0 = today, 1 = tomorrow, then "Mon 2 Dec". */
export function formatDateLabel(dateStr: string, today = getTodayIST()): string {
  if (dateStr === today) return 'Today';
  if (dateStr === addDaysIST(today, 1)) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const weekday = getWeekdayIST(dateStr);
  return `${weekday ?? ''} ${d} ${MONTHS[m - 1] ?? ''}`.trim();
}

/** Always-one-date search: clamp stray URL dates into [today, today+60]. */
export function normalizeSearchDate(
  raw: string | null | undefined,
  today = getTodayIST()
): string {
  if (!raw || raw < today) return today;
  const max = addDaysIST(today, 60);
  return raw > max ? max : raw;
}

/** Next 14 selectable days for the date strip. */
export function searchDateOptions(
  today = getTodayIST(),
  days = 14
): { date: string; label: string }[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDaysIST(today, i);
    return { date, label: formatDateLabel(date, today) };
  });
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function tripDurationMinutes(
  departureTime: string,
  arrivalTime: string,
  arrivalDayOffset = 0
): number {
  const dep = timeToMinutes(departureTime);
  const arr = timeToMinutes(arrivalTime);
  if (dep < 0 || arr < 0) return -1;
  return arrivalDayOffset * 1440 + arr - dep;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

/** Trip duration including the arrival-day offset (e.g. 45h 30m). */
export function calculateTripDuration(
  departureTime: string,
  arrivalTime: string,
  arrivalDayOffset = 0
): string {
  const minutes = tripDurationMinutes(departureTime, arrivalTime, arrivalDayOffset);
  return formatDuration(Math.max(minutes, 0));
}

/** Preselect +1 when arrival time is at/before departure time. */
export function suggestedArrivalDayOffset(
  departureTime: string,
  arrivalTime: string
): number {
  const dep = timeToMinutes(departureTime);
  const arr = timeToMinutes(arrivalTime);
  return dep >= 0 && arr >= 0 && arr <= dep ? 1 : 0;
}

export function parseDurationMinutes(duration: string): number {
  const match = /^(-?\d+)h\s*(\d+)m$/.exec(duration.trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Migration helper: derive arrivalDayOffset from a stored duration string. */
export function deriveArrivalDayOffset(
  departureTime: string,
  duration: string
): number {
  const dep = timeToMinutes(departureTime);
  const minutes = parseDurationMinutes(duration);
  if (dep < 0 || minutes < 0) return 0;
  return Math.max(0, Math.min(5, Math.floor((dep + minutes) / 1440)));
}

/** IST departure datetime string used by the shared booking-phase rule. */
export function isTripDeparted(
  travelDate: string | undefined,
  departureTime: string,
  now = getNowIST()
): boolean {
  const date = travelDate?.trim();
  if (!date) return false;
  if (date < now.date) return true;
  if (date > now.date) return false;
  return departureTime.trim() <= now.time;
}

/** Single source of truth for a booking's lifecycle phase. */
export function getBookingPhase(
  booking: Pick<Booking, 'status' | 'travelDate' | 'departureTime'>,
  now = getNowIST()
): BookingPhase {
  if (booking.status === 'cancelled') return 'cancelled';
  return isTripDeparted(booking.travelDate, booking.departureTime, now)
    ? 'departed'
    : 'upcoming';
}

/** departureAt as an ISO instant built from IST date+time (UTC = IST - 5:30). */
export function getDepartureAtISO(
  travelDate: string | undefined,
  departureTime: string
): string {
  const date = travelDate?.trim() || getTodayIST();
  const [h, m] = departureTime.split(':').map(Number);
  const safeH = Number.isNaN(h) ? 0 : h;
  const safeM = Number.isNaN(m) ? 0 : m;
  // YYYY-MM-DDTHH:mm in Asia/Kolkata -> UTC instant.
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(
    Date.UTC(y, mo - 1, d, safeH - 5, safeM - 30)
  ).toISOString();
}

/** Live preview count: trips in [startDate, startDate+daysAhead) by weekday. */
export function countTripsInWindow(
  startDate: string,
  daysAhead: number,
  operatingDays: DayOfWeek[],
  includeReturn = false
): number {
  const daySet = new Set<DayOfWeek>(operatingDays);
  let onward = 0;
  for (let i = 0; i < daysAhead; i++) {
    const weekday = getWeekdayIST(addDaysIST(startDate, i));
    if (weekday && daySet.has(weekday)) onward++;
  }
  return includeReturn ? onward * 2 : onward;
}
