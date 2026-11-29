import { HydratedDocument, Types } from 'mongoose';
import { addDaysIST, getNowIST, getTodayIST, getWeekdayIST } from '@/lib/date-ist';
import {
  calculateTripDuration,
  countTripsInWindow,
} from '@/lib/trip-utils';
import ScheduleModel, { ISchedule } from '@/models/Schedule';
import { BusType, DayOfWeek } from '@/types';

export { calculateTripDuration, countTripsInWindow };

/** Routes are permanent: trips are always topped up this far ahead. */
export const ROLLING_WINDOW_DAYS = 60;

export interface ServiceShape {
  serviceId: Types.ObjectId;
  busId: Types.ObjectId;
  busName: string;
  busNumber: string;
  busType: BusType;
  totalSeats: number;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  duration: string;
  fare: number;
  operatingDays: DayOfWeek[];
  return: {
    enabled?: boolean;
    departureTime?: string;
    arrivalTime?: string;
    arrivalDayOffset?: number;
    fare?: number;
  };
  startDate: string;
}

/**
 * Generate one dated document per operating day in the rolling window, for the
 * onward leg and (when enabled) the same-day return leg. Existing trips are
 * skipped by the unique index at insert time.
 */
export function generateServiceTrips(service: ServiceShape): Record<string, unknown>[] {
  const today = getTodayIST();
  const start = service.startDate > today ? service.startDate : today;
  const daySet = new Set<DayOfWeek>(service.operatingDays);
  const docs: Record<string, unknown>[] = [];

  const r = service.return;
  const hasReturn = Boolean(
    r?.enabled && r.departureTime?.trim() && r.arrivalTime?.trim()
  );
  const rDep = r?.departureTime?.trim() ?? '';
  const rArr = r?.arrivalTime?.trim() ?? '';
  const rOffset = r?.arrivalDayOffset ?? 0;
  const rDuration = hasReturn
    ? calculateTripDuration(rDep, rArr, rOffset)
    : '';
  const rFare = r?.fare && r.fare > 0 ? r.fare : service.fare;

  for (let i = 0; i < ROLLING_WINDOW_DAYS; i++) {
    const travelDate = addDaysIST(start, i);
    const weekday = getWeekdayIST(travelDate);
    if (!weekday || !daySet.has(weekday)) continue;

    const base = {
      serviceId: service.serviceId,
      busId: service.busId,
      busName: service.busName,
      busNumber: service.busNumber,
      busType: service.busType,
      totalSeats: service.totalSeats,
      fare: service.fare,
      bookedSeats: [],
      operatingDays: service.operatingDays,
      travelDate,
    };
    docs.push({
      ...base,
      origin: service.origin,
      destination: service.destination,
      departureTime: service.departureTime,
      arrivalTime: service.arrivalTime,
      arrivalDayOffset: service.arrivalDayOffset,
      duration: service.duration,
      isReturnLeg: false,
    });
    if (hasReturn) {
      docs.push({
        ...base,
        origin: service.destination,
        destination: service.origin,
        departureTime: rDep,
        arrivalTime: rArr,
        arrivalDayOffset: rOffset,
        duration: rDuration,
        fare: rFare,
        isReturnLeg: true,
      });
    }
  }
  return docs;
}

/** Window start/end helpers used by the sync/migration layer. */
export function rollingWindowStart(): string {
  return getTodayIST();
}

export function rollingWindowEnd(): string {
  const now = getNowIST();
  return addDaysIST(now.date, ROLLING_WINDOW_DAYS);
}

/** Insert with ordered:false so duplicate dated trips are silently skipped. */
export async function insertSchedulesSkippingDuplicates(
  docs: Record<string, unknown>[]
): Promise<HydratedDocument<ISchedule>[]> {
  if (docs.length === 0) return [];
  try {
    return (await ScheduleModel.insertMany(docs, {
      ordered: false,
    })) as HydratedDocument<ISchedule>[];
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'insertedDocs' in err &&
      Array.isArray((err as { insertedDocs?: unknown[] }).insertedDocs)
    ) {
      return (err as { insertedDocs: HydratedDocument<ISchedule>[] })
        .insertedDocs;
    }
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 11000
    ) {
      return [];
    }
    throw err;
  }
}
