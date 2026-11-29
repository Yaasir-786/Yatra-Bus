import { Types } from 'mongoose';
import { getBookableScheduleQuery, escapeRegex } from '@/lib/schedule-query';
import ScheduleModel from '@/models/Schedule';
import { PopularRoute } from '@/types';

interface RouteDoc {
  origin: string;
  destination: string;
  fare: number;
  duration?: string;
  travelDate?: string;
}

/** Distinct bookable routes, sorted by number of upcoming trips. */
export async function getPopularRoutes(
  limit = 12,
  pausedServiceIds: string[] = []
): Promise<PopularRoute[]> {
  const query: Record<string, unknown> = getBookableScheduleQuery();
  if (pausedServiceIds.length > 0) {
    query.serviceId = {
      $nin: pausedServiceIds
        .filter((id) => /^[a-f0-9]{24}$/i.test(id))
        .map((id) => new Types.ObjectId(id)),
    };
  }
  const docs = await ScheduleModel.find(query)
    .select('origin destination fare duration travelDate')
    .lean<RouteDoc[]>();

  const routes = new Map<string, PopularRoute>();
  for (const doc of docs) {
    const key = `${doc.origin}::${doc.destination}`;
    const existing = routes.get(key);
    if (!existing) {
      routes.set(key, {
        origin: doc.origin,
        destination: doc.destination,
        startingFare: doc.fare,
        duration: doc.duration || '4h 00m',
        upcomingTrips: 1,
        nextDate: doc.travelDate || '',
      });
      continue;
    }
    existing.upcomingTrips += 1;
    existing.startingFare = Math.min(existing.startingFare, doc.fare);
    if (
      doc.travelDate &&
      (!existing.nextDate || doc.travelDate < existing.nextDate)
    ) {
      existing.nextDate = doc.travelDate;
    }
  }

  return Array.from(routes.values())
    .sort(
      (a, b) =>
        b.upcomingTrips - a.upcomingTrips || a.origin.localeCompare(b.origin)
    )
    .slice(0, limit);
}

/** Next bookable dates for one route (used by the /buses empty state). */
export async function getNextDatesForRoute(
  origin: string,
  destination: string,
  limit = 8,
  pausedServiceIds: string[] = []
): Promise<string[]> {
  const o = origin.trim();
  const d = destination.trim();
  if (!o || !d) return [];
  const query: Record<string, unknown> = {
    ...getBookableScheduleQuery(),
    ...(pausedServiceIds.length > 0
      ? {
          serviceId: {
            $nin: pausedServiceIds
              .filter((id) => Types.ObjectId.isValid(id))
              .map((id) => new Types.ObjectId(id)),
          },
        }
      : {}),
    origin: new RegExp(`^${escapeRegex(o)}$`, 'i'),
    destination: new RegExp(`^${escapeRegex(d)}$`, 'i'),
  };
  const docs = await ScheduleModel.find(query)
    .select('travelDate')
    .sort({ travelDate: 1 })
    .lean<{ travelDate?: string }[]>();
  const dates = docs
    .map((doc) => doc.travelDate?.trim())
    .filter((date): date is string => Boolean(date));
  return Array.from(new Set(dates)).slice(0, limit);
}
