import { Types } from 'mongoose';
import { addDaysIST, getTodayIST } from '@/lib/date-ist';
import {
  generateServiceTrips,
  insertSchedulesSkippingDuplicates,
  ROLLING_WINDOW_DAYS,
  type ServiceShape,
} from '@/lib/schedule-generator';
import { deriveArrivalDayOffset } from '@/lib/trip-utils';
import RouteServiceModel, { IRouteService } from '@/models/RouteService';
import ScheduleModel from '@/models/Schedule';
import { DAYS_OF_WEEK, DayOfWeek } from '@/types';

const THROTTLE_MS = 10 * 60 * 1000;

let lastRun = 0;
let migrationDone = false;
let inFlight: Promise<SyncResult> | null = null;

export interface SyncResult {
  services: number;
  created: number;
  skipped: number;
  migration: string;
}

interface ServiceDoc {
  _id: Types.ObjectId;
  busId: Types.ObjectId;
  busName: string;
  busNumber: string;
  busType: IRouteService['busType'];
  totalSeats: number;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset?: number;
  duration?: string;
  fare: number;
  operatingDays: DayOfWeek[];
  return?: IRouteService['return'];
  startDate: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface LegacyGroup {
  key: string;
  busId: Types.ObjectId;
  busName: string;
  busNumber: string;
  busType: ServiceDoc['busType'];
  totalSeats: number;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  fare: number;
  duration: string;
  arrivalDayOffset: number;
  operatingDays: DayOfWeek[];
  startDate: string;
  createdAt: Date;
  ids: Types.ObjectId[];
}

function signature(
  busId: string,
  origin: string,
  destination: string,
  departureTime: string,
  arrivalTime: string,
  fare: number
): string {
  return `${busId}|${origin}|${destination}|${departureTime}|${arrivalTime}|${fare}`;
}

function serviceShape(doc: ServiceDoc): ServiceShape {
  return {
    serviceId: doc._id,
    busId: doc.busId,
    busName: doc.busName,
    busNumber: doc.busNumber,
    busType: doc.busType,
    totalSeats: doc.totalSeats,
    origin: doc.origin,
    destination: doc.destination,
    departureTime: doc.departureTime,
    arrivalTime: doc.arrivalTime,
    arrivalDayOffset: doc.arrivalDayOffset ?? 0,
    duration: doc.duration ?? '4h 00m',
    fare: doc.fare,
    operatingDays: doc.operatingDays,
    return: doc.return ?? { enabled: false },
    startDate: doc.startDate || getTodayIST(),
  };
}

/** One-time, idempotent migration of legacy undated/unlinked schedules. */
export async function migrateLegacySchedules(): Promise<string> {
  const legacy = await ScheduleModel.find({ serviceId: { $exists: false } })
    .sort({ createdAt: 1 })
    .lean();
  if (legacy.length === 0) return 'migration: no legacy trips';

  const existingServices = await RouteServiceModel.find({}).lean<ServiceDoc[]>();
  const bySignature = new Map<string, ServiceDoc>();
  for (const s of existingServices) {
    bySignature.set(
      signature(
        s.busId.toString(), s.origin, s.destination,
        s.departureTime, s.arrivalTime, s.fare
      ),
      s
    );
  }

  const groups = new Map<string, LegacyGroup>();
  for (const doc of legacy) {
    const key = signature(
      doc.busId.toString(), doc.origin, doc.destination,
      doc.departureTime, doc.arrivalTime, doc.fare
    );
    let group = groups.get(key);
    if (!group) {
      const createdAt = doc.createdAt instanceof Date ? doc.createdAt : new Date(doc.createdAt);
      group = {
        key,
        busId: doc.busId,
        busName: doc.busName,
        busNumber: doc.busNumber,
        busType: doc.busType,
        totalSeats: doc.totalSeats,
        origin: doc.origin,
        destination: doc.destination,
        departureTime: doc.departureTime,
        arrivalTime: doc.arrivalTime,
        fare: doc.fare,
        duration: doc.duration || '4h 00m',
        arrivalDayOffset: deriveArrivalDayOffset(doc.departureTime, doc.duration || ''),
        operatingDays: [],
        startDate: doc.travelDate || getTodayIST(),
        createdAt,
        ids: [],
      };
      groups.set(key, group);
    }
    group.ids.push(doc._id);
    if (doc.travelDate && doc.travelDate < group.startDate) group.startDate = doc.travelDate;
    for (const day of doc.operatingDays ?? []) {
      if (!group.operatingDays.includes(day)) group.operatingDays.push(day);
    }
  }

  let created = 0;
  let merged = 0;
  let tagged = 0;
  const consumed = new Set<string>();

  for (const group of [...groups.values()].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
  )) {
    if (consumed.has(group.key)) continue;

    // Find the reverse-direction group for the same bus: merge as return leg.
    const reverseKey = signature(
      group.busId.toString(), group.destination, group.origin,
      '', '', group.fare
    );
    const reverse = [...groups.values()].find(
      (g) =>
        !consumed.has(g.key) &&
        g.key !== group.key &&
        g.busId.toString() === group.busId.toString() &&
        g.origin === group.destination &&
        g.destination === group.origin
    );
    void reverseKey;

    const days = group.operatingDays.length > 0 ? group.operatingDays : [...DAYS_OF_WEEK];
    let service = bySignature.get(group.key);

    if (!service) {
      const doc: Record<string, unknown> = {
        busId: group.busId,
        busName: group.busName,
        busNumber: group.busNumber,
        busType: group.busType,
        totalSeats: group.totalSeats,
        origin: group.origin,
        destination: group.destination,
        departureTime: group.departureTime,
        arrivalTime: group.arrivalTime,
        arrivalDayOffset: group.arrivalDayOffset,
        duration: group.duration,
        fare: group.fare,
        operatingDays: days,
        startDate: group.startDate,
        active: true,
        return: { enabled: false },
      };
      if (reverse) {
        const rDays = reverse.operatingDays.length > 0 ? reverse.operatingDays : days;
        doc.return = {
          enabled: true,
          departureTime: reverse.departureTime,
          arrivalTime: reverse.arrivalTime,
          arrivalDayOffset: reverse.arrivalDayOffset,
          fare: reverse.fare,
        };
        doc.operatingDays = Array.from(new Set([...days, ...rDays]));
      }
      const inserted = await RouteServiceModel.create(doc);
      service = inserted.toObject() as unknown as ServiceDoc;
      bySignature.set(group.key, service);
      created++;
    } else if (reverse && !service.return?.enabled) {
      await RouteServiceModel.findByIdAndUpdate(service._id, {
        $set: {
          'return.enabled': true,
          'return.departureTime': reverse.departureTime,
          'return.arrivalTime': reverse.arrivalTime,
          'return.arrivalDayOffset': reverse.arrivalDayOffset,
          'return.fare': reverse.fare,
        },
      });
      merged++;
    }

    await ScheduleModel.updateMany(
      { _id: { $in: group.ids } },
      {
        $set: {
          serviceId: service._id,
          isReturnLeg: false,
          arrivalDayOffset: group.arrivalDayOffset,
        },
      }
    );
    tagged += group.ids.length;
    consumed.add(group.key);

    if (reverse) {
      await ScheduleModel.updateMany(
        { _id: { $in: reverse.ids } },
        {
          $set: {
            serviceId: service._id,
            isReturnLeg: true,
            arrivalDayOffset: reverse.arrivalDayOffset,
          },
        }
      );
      tagged += reverse.ids.length;
      consumed.add(reverse.key);
    }
  }

  const summary = `migration: ${created} services created, ${merged} return legs merged, ${tagged} trips tagged`;
  console.log(`[service-sync] ${summary}`);
  return summary;
}

async function doSync(options?: { force?: boolean; runMigration?: boolean }): Promise<SyncResult> {
  const migration =
    options?.runMigration || !migrationDone
      ? await migrateLegacySchedules()
      : 'already done';
  migrationDone = true;

  const services = await RouteServiceModel.find({ active: true }).lean<ServiceDoc[]>();
  const today = getTodayIST();
  const end = addDaysIST(today, ROLLING_WINDOW_DAYS);
  let created = 0;
  let skipped = 0;

  for (const service of services) {
    const docs = generateServiceTrips(serviceShape(service));
    if (docs.length === 0) continue;
    const start = service.startDate > today ? service.startDate : today;
    const existing = await ScheduleModel.countDocuments({
      serviceId: service._id,
      travelDate: { $gte: start, $lt: end },
    });
    if (existing >= docs.length) {
      skipped += docs.length;
      continue;
    }
    const inserted = await insertSchedulesSkippingDuplicates(docs);
    created += inserted.length;
    skipped += docs.length - inserted.length;
  }

  const result: SyncResult = {
    services: services.length,
    created,
    skipped,
    migration,
  };
  if (created > 0 || migration !== 'already done') {
    console.log(
      `[service-sync] top-up: ${services.length} services, ${created} trips created, ${skipped} already existed`
    );
  }
  return result;
}

/**
 * Called from public/admin GET handlers. Throttled to at most once per 10 min,
 * de-duplicated under concurrency; `force` re-runs immediately (after creating
 * a service or in tests).
 */
export async function syncRouteServices(
  options?: { force?: boolean; runMigration?: boolean }
): Promise<SyncResult> {
  const now = Date.now();
  if (!options?.force && now - lastRun < THROTTLE_MS) {
    return { services: 0, created: 0, skipped: 0, migration: 'throttled' };
  }
  if (inFlight) return inFlight;
  inFlight = doSync(options);
  try {
    return await inFlight;
  } finally {
    lastRun = Date.now();
    inFlight = null;
  }
}
