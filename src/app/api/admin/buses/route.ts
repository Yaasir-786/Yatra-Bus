import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { getNowIST, getTodayIST } from '@/lib/date-ist';
import {
  generateServiceTrips,
  insertSchedulesSkippingDuplicates,
} from '@/lib/schedule-generator';
import { calculateTripDuration, tripDurationMinutes } from '@/lib/trip-utils';
import { syncRouteServices } from '@/lib/service-sync';
import {
  serializeBus,
  serializeRouteService,
  serializeSchedule,
} from '@/lib/serializers';
import RouteServiceModel from '@/models/RouteService';
import BookingModel from '@/models/Booking';
import ScheduleModel from '@/models/Schedule';
import BusModel from '@/models/Bus';
import { BusType, DAYS_OF_WEEK, DayOfWeek } from '@/types';

function validOffset(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isInteger(n) && n >= 0 && n <= 5 ? n : -1;
}

export async function GET() {
  try {
    await requireAdmin();
    await connectDB();
    await syncRouteServices();

    const [buses, services, schedules] = await Promise.all([
      BusModel.find().sort({ createdAt: -1 }).lean(),
      RouteServiceModel.find().sort({ createdAt: -1 }).lean(),
      ScheduleModel.find().sort({ travelDate: 1, departureTime: 1 }).lean(),
    ]);

    // Upcoming confirmed bookings per service (for the pause warning).
    const now = getNowIST();
    const upcomingTrips = await ScheduleModel.find({
      serviceId: { $exists: true },
      $or: [
        { travelDate: { $gt: now.date } },
        { travelDate: now.date, departureTime: { $gt: now.time } },
      ],
    })
      .select('_id serviceId')
      .lean<{ _id: import('mongoose').Types.ObjectId; serviceId: import('mongoose').Types.ObjectId }[]>();
    const bookingCounts: Record<string, number> = {};
    if (upcomingTrips.length > 0) {
      const grouped = await BookingModel.aggregate<{
        _id: import('mongoose').Types.ObjectId;
        n: number;
      }>([
        {
          $match: {
            status: 'confirmed',
            scheduleId: { $in: upcomingTrips.map((t) => t._id) },
          },
        },
        {
          $lookup: {
            from: 'schedules',
            localField: 'scheduleId',
            foreignField: '_id',
            as: 'trip',
          },
        },
        { $unwind: '$trip' },
        { $group: { _id: '$trip.serviceId', n: { $sum: 1 } } },
      ]);
      for (const row of grouped) bookingCounts[row._id.toString()] = row.n;
    }

    return NextResponse.json({
      buses: buses.map(serializeBus),
      services: services.map(serializeRouteService),
      serviceBookingCounts: bookingCounts,
      schedules: schedules.map((s) => ({
        ...serializeSchedule(s),
        serviceId: s.serviceId?.toString() ?? undefined,
        isReturnLeg: Boolean(s.isReturnLeg),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = (await request.json()) as {
      busName?: string;
      busNumber?: string;
      busType?: BusType;
      totalSeats?: number;
      amenities?: string[];
      origin?: string;
      destination?: string;
      departureTime?: string;
      arrivalTime?: string;
      arrivalDayOffset?: number;
      fare?: number;
      operatingDays?: string[];
      startDate?: string;
      createReturn?: boolean;
      returnDepartureTime?: string;
      returnArrivalTime?: string;
      returnArrivalDayOffset?: number;
    };

    const busName = body.busName?.trim() ?? '';
    const busNumber = body.busNumber?.trim().toUpperCase() ?? '';
    const busType: BusType = body.busType ?? 'AC';
    const totalSeats = Number(body.totalSeats ?? 32);
    const amenities = Array.isArray(body.amenities) ? body.amenities : [busType];
    const origin = body.origin?.trim() ?? '';
    const destination = body.destination?.trim() ?? '';
    const departureTime = body.departureTime?.trim() ?? '';
    const arrivalTime = body.arrivalTime?.trim() ?? '';
    const arrivalDayOffset = validOffset(body.arrivalDayOffset);
    const returnArrivalDayOffset = validOffset(body.returnArrivalDayOffset);
    const fare = Number(body.fare ?? 0);

    const parsedDays = Array.isArray(body.operatingDays)
      ? body.operatingDays.filter((d): d is DayOfWeek =>
          (DAYS_OF_WEEK as readonly string[]).includes(d)
        )
      : [];
    const operatingDays: DayOfWeek[] =
      parsedDays.length > 0 ? parsedDays : [...DAYS_OF_WEEK];

    const startDate = body.startDate?.trim() || getTodayIST();

    if (
      !busName ||
      !busNumber ||
      !origin ||
      !destination ||
      !departureTime ||
      !arrivalTime ||
      fare < 1
    ) {
      return NextResponse.json(
        { error: 'Please complete all required bus and schedule fields.' },
        { status: 400 }
      );
    }
    if (origin.toLowerCase() === destination.toLowerCase()) {
      return NextResponse.json(
        { error: 'Origin and destination cities must be different.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(totalSeats) || totalSeats < 12 || totalSeats > 60) {
      return NextResponse.json(
        { error: 'Total seats must be between 12 and 60.' },
        { status: 400 }
      );
    }
    if (arrivalDayOffset < 0 || returnArrivalDayOffset < 0) {
      return NextResponse.json(
        { error: 'Arrival day offset must be between 0 and 5.' },
        { status: 400 }
      );
    }
    const onwardMinutes = tripDurationMinutes(
      departureTime,
      arrivalTime,
      arrivalDayOffset
    );
    if (onwardMinutes <= 0) {
      return NextResponse.json(
        { error: 'Arrival must be after departure.' },
        { status: 400 }
      );
    }
    if (startDate < getTodayIST()) {
      return NextResponse.json(
        { error: 'Start date cannot be in the past.' },
        { status: 400 }
      );
    }

    const rDep = body.returnDepartureTime?.trim() ?? '';
    const rArr = body.returnArrivalTime?.trim() ?? '';
    const hasReturn = Boolean(body.createReturn && rDep && rArr);
    const returnFare = fare;
    if (hasReturn) {
      const rMinutes = tripDurationMinutes(rDep, rArr, returnArrivalDayOffset);
      if (rMinutes <= 0) {
        return NextResponse.json(
          { error: 'Return arrival must be after return departure.' },
          { status: 400 }
        );
      }
    }

    await connectDB();

    let bus = await BusModel.findOne({ busNumber });
    if (!bus) {
      bus = await BusModel.create({
        busName,
        busNumber,
        busType,
        totalSeats,
        amenities,
      });
    }

    const service = await RouteServiceModel.create({
      busId: bus._id,
      busName: bus.busName,
      busNumber: bus.busNumber,
      busType: bus.busType,
      totalSeats: bus.totalSeats,
      origin,
      destination,
      departureTime,
      arrivalTime,
      arrivalDayOffset,
      duration: calculateTripDuration(departureTime, arrivalTime, arrivalDayOffset),
      fare,
      operatingDays,
      startDate,
      active: true,
      return: hasReturn
        ? {
            enabled: true,
            departureTime: rDep,
            arrivalTime: rArr,
            arrivalDayOffset: returnArrivalDayOffset,
            fare: returnFare,
          }
        : { enabled: false },
    });

    const docs = generateServiceTrips({
      serviceId: service._id,
      busId: service.busId,
      busName: service.busName,
      busNumber: service.busNumber,
      busType: service.busType,
      totalSeats: service.totalSeats,
      origin: service.origin,
      destination: service.destination,
      departureTime: service.departureTime,
      arrivalTime: service.arrivalTime,
      arrivalDayOffset: service.arrivalDayOffset,
      duration: service.duration,
      fare: service.fare,
      operatingDays: service.operatingDays,
      return: service.return,
      startDate: service.startDate,
    });
    const inserted = await insertSchedulesSkippingDuplicates(docs);

    return NextResponse.json(
      {
        bus: serializeBus(bus),
        service: serializeRouteService(service),
        schedule: inserted[0]
          ? {
              id: inserted[0]._id.toString(),
              serviceId: service._id.toString(),
              isReturnLeg: false,
              travelDate: inserted[0].travelDate,
              departureTime: inserted[0].departureTime,
              arrivalTime: inserted[0].arrivalTime,
              fare: inserted[0].fare,
            }
          : null,
        totalCreated: inserted.length,
        created: inserted.length,
        skipped: Math.max(docs.length - inserted.length, 0),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
