import { Types } from 'mongoose';
import { getNowIST, getWeekdayIST } from '@/lib/date-ist';
import { BusType } from '@/types';

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface ScheduleQueryParams {
  origin?: string;
  destination?: string;
  travelDate?: string;
  busType?: string;
  maxFare?: number;
  /** Include already-departed trips when searching today (for greyed cards). */
  includeDeparted?: boolean;
  /** IDs of paused RouteServices to hide from public results. */
  pausedServiceIds?: string[];
}

/**
 * The single shared "bookable" rule: legacy recurring docs (travelDate '' or
 * missing) stay visible; dated docs must not have departed in IST yet.
 * Used by search, stats, /api/routes and the home page's initial data.
 */
export function getBookableScheduleQuery(): Record<string, unknown> {
  const now = getNowIST();
  return {
    $or: [
      { travelDate: '' },
      { travelDate: { $exists: false } },
      { travelDate: { $gt: now.date } },
      { travelDate: now.date, departureTime: { $gt: now.time } },
    ],
  };
}

export function buildScheduleQuery(
  params: ScheduleQueryParams
): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  const andConditions: Record<string, unknown>[] = [];
  const now = getNowIST();

  const origin = params.origin?.trim();
  const destination = params.destination?.trim();
  const travelDate = params.travelDate?.trim();
  const busType = params.busType?.trim();
  const maxFare = params.maxFare;

  if (origin) {
    query.origin = new RegExp(`^${escapeRegex(origin)}$`, 'i');
  }
  if (destination) {
    query.destination = new RegExp(`^${escapeRegex(destination)}$`, 'i');
  }
  if (
    busType &&
    (['AC', 'Non-AC', 'Sleeper'] as BusType[]).includes(busType as BusType)
  ) {
    query.busType = busType;
  }
  if (typeof maxFare === 'number' && !Number.isNaN(maxFare) && maxFare > 0) {
    query.fare = { $lte: maxFare };
  }

  if (travelDate) {
    const weekday = getWeekdayIST(travelDate);
    andConditions.push({
      $or: [
        { travelDate },
        { travelDate: '' },
        { travelDate: { $exists: false } },
      ],
    });
    if (weekday) {
      andConditions.push({
        $or: [
          { operatingDays: weekday },
          { operatingDays: { $exists: false } },
          { operatingDays: { $size: 0 } },
        ],
      });
    }
    // Past dates yield no results; tell the UI via the search endpoint.
    if (travelDate < now.date && !params.includeDeparted) {
      query._id = { $in: [] };
    }
    // For "today" searches, hide already-departed trips unless explicitly asked.
    if (travelDate === now.date && !params.includeDeparted) {
      andConditions.push({
        $or: [
          { travelDate: { $ne: now.date } },
          { departureTime: { $gt: now.time } },
        ],
      });
    }
  } else {
    andConditions.push(getBookableScheduleQuery());
  }

  if (params.pausedServiceIds) {
    andConditions.push({
      serviceId: {
        $nin: params.pausedServiceIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id)),
      },
    });
  }

  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  return query;
}
