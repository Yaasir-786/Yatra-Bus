import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { handleApiError } from '@/lib/auth-guard';
import { getTodayIST, isScheduleInPastIST } from '@/lib/date-ist';
import { normalizeSearchDate } from '@/lib/trip-utils';
import {
  buildScheduleQuery,
  escapeRegex,
  getBookableScheduleQuery,
} from '@/lib/schedule-query';
import { syncRouteServices } from '@/lib/service-sync';
import { getPausedServiceIds, pausedServiceFilter } from '@/lib/service-visibility';
import { serializeBus, serializeSchedule } from '@/lib/serializers';
import ScheduleModel from '@/models/Schedule';
import BusModel from '@/models/Bus';
import { Schedule, SearchResult } from '@/types';

/**
 * Combined search: one card per bus, with its reverse-direction trip attached
 * as a return row. Today's departed trips are included with departed=true.
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB();
    await syncRouteServices();

    const { searchParams } = new URL(request.url);
    const origin = searchParams.get('origin')?.trim() ?? '';
    const destination = searchParams.get('destination')?.trim() ?? '';
    const busType = searchParams.get('busType')?.trim() ?? undefined;
    const maxFareParam = searchParams.get('maxFare')?.trim();
    const maxFare = maxFareParam ? Number(maxFareParam) : undefined;

    const o = origin.toLowerCase();
    const d = destination.toLowerCase();
    const today = getTodayIST();
    // A bus search is ALWAYS for exactly one date; missing/past dates clamp to today.
    const travelDate = normalizeSearchDate(
      searchParams.get('travelDate'),
      today
    );
    // For an explicit today search we want ALL of today's trips, including
    // already-departed ones; the UI renders those greyed out.
    const includeDeparted = travelDate === today;
    const pausedIds = await getPausedServiceIds();

    const query = buildScheduleQuery({
      origin,
      destination,
      travelDate,
      busType,
      maxFare,
      includeDeparted,
      pausedServiceIds: pausedIds,
    });

    const [docs, busDocs] = await Promise.all([
      ScheduleModel.find(query)
        .sort({ travelDate: 1, departureTime: 1 })
        .lean(),
      BusModel.find().lean(),
    ]);

    // Return legs run in the reverse direction, so they are not in the main
    // filtered result. Fetch them separately for the same buses/dates.
    const busIds = Array.from(
      new Set(docs.map((d) => d.busId.toString()))
    ).map((id) => new mongoose.Types.ObjectId(id));
    let reverseDocs: typeof docs = [];
    if (o && d && busIds.length > 0) {
      const reverseQuery: Record<string, unknown> = {
        ...pausedServiceFilter(pausedIds),
        busId: { $in: busIds },
        origin: new RegExp(`^${escapeRegex(d)}$`, 'i'),
        destination: new RegExp(`^${escapeRegex(o)}$`, 'i'),
      };
      if (travelDate) {
        // No departure-time filter here: for today this includes already-departed
        // reverse legs so the return row can be shown greyed, never dropped.
        reverseQuery.travelDate = travelDate;
      } else {
        Object.assign(reverseQuery, getBookableScheduleQuery());
      }
      reverseDocs = await ScheduleModel.find(reverseQuery)
        .sort({ travelDate: 1, departureTime: 1 })
        .lean();
    }

    const mainIds = new Set(docs.map((d) => d._id.toString()));
    const seen = new Set<string>();
    const allDocs = [...docs, ...reverseDocs].filter((doc) => {
      const key = doc._id.toString();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const trips: Schedule[] = allDocs.map((doc) => ({
      ...serializeSchedule(doc),
      serviceId: doc.serviceId?.toString() ?? undefined,
      isReturnLeg: Boolean(doc.isReturnLeg),
      departed: isScheduleInPastIST(doc.travelDate, doc.departureTime),
    }));

    const matchesDirection = (t: Schedule) =>
      (!o || t.origin.toLowerCase() === o) &&
      (!d || t.destination.toLowerCase() === d);

    let mainCandidates = trips.filter(
      (t) => ((o && d) || (o || d) ? mainIds.has(t.id) : true) && matchesDirection(t)
    );
    if (!o && !d) {
      // Collapse pairs: keep the onward leg as the main card, and lone legs.
      mainCandidates = trips.filter(
        (t) =>
          !t.isReturnLeg ||
          !trips.some(
            (other) =>
              other.id !== t.id &&
              other.serviceId &&
              other.serviceId === t.serviceId &&
              other.travelDate === t.travelDate &&
              other.isReturnLeg !== t.isReturnLeg
          )
      );
    }

    const results: SearchResult[] = mainCandidates.map((trip) => {
      const returnTrip = trips
        .filter(
          (t) =>
            t.id !== trip.id &&
            t.busId === trip.busId &&
            t.travelDate === trip.travelDate &&
            t.origin.toLowerCase() === trip.destination.toLowerCase() &&
            t.destination.toLowerCase() === trip.origin.toLowerCase()
        )
        .sort((a, b) => a.departureTime.localeCompare(b.departureTime))[0];
      return returnTrip ? { trip, returnTrip } : { trip };
    });

    results.sort(
      (a, b) =>
        Number(Boolean(a.trip.departed)) - Number(Boolean(b.trip.departed)) ||
        a.trip.departureTime.localeCompare(b.trip.departureTime)
    );

    return NextResponse.json({
      results,
      total: results.length,
      buses: busDocs.map(serializeBus),
      travelDate,
      datePassed: false,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
