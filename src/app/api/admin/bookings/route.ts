import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { getNowIST } from '@/lib/date-ist';
import { getBookingPhase } from '@/lib/trip-utils';
import BookingModel from '@/models/Booking';
import { serializeBooking } from '@/lib/serializers';
import { Booking, BookingPhase } from '@/types';

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const phase = (searchParams.get('phase') ?? 'all').trim();
    const q = searchParams.get('q')?.trim();
    const now = getNowIST();
    const departedQuery = {
      $or: [
        { travelDate: { $lt: now.date } },
        { travelDate: now.date, departureTime: { $lte: now.time } },
      ],
    };
    const upcomingQuery = {
      $or: [
        { travelDate: { $gt: now.date } },
        { travelDate: now.date, departureTime: { $gt: now.time } },
        { travelDate: '' },
        { travelDate: { $exists: false } },
      ],
    };

    // Counts & passenger totals computed in MongoDB, never by loading all docs.
    const [
      upcomingRow,
      departedRow,
      cancelledCount,
      allCount,
    ] = await Promise.all([
      BookingModel.aggregate<{ bookings: number; passengers: number }>([
        { $match: { status: 'confirmed', ...upcomingQuery } },
        {
          $group: {
            _id: null,
            bookings: { $sum: 1 },
            passengers: { $sum: { $size: '$passengers' } },
          },
        },
      ]),
      BookingModel.aggregate<{ bookings: number; passengers: number }>([
        { $match: { status: 'confirmed', ...departedQuery } },
        {
          $group: {
            _id: null,
            bookings: { $sum: 1 },
            passengers: { $sum: { $size: '$passengers' } },
          },
        },
      ]),
      BookingModel.countDocuments({ status: 'cancelled' }),
      BookingModel.countDocuments(),
    ]);

    const counts = {
      upcoming: upcomingRow[0]?.bookings ?? 0,
      departed: departedRow[0]?.bookings ?? 0,
      cancelled: cancelledCount,
      all: allCount,
    };
    const passengers = {
      upcomingPassengers: upcomingRow[0]?.passengers ?? 0,
      departedPassengers: departedRow[0]?.passengers ?? 0,
    };

    const query: Record<string, unknown> = {};
    const and: Record<string, unknown>[] = [];
    if (phase === 'upcoming') {
      query.status = 'confirmed';
      and.push(upcomingQuery);
    } else if (phase === 'departed') {
      query.status = 'confirmed';
      and.push(departedQuery);
    } else if (phase === 'cancelled') {
      query.status = 'cancelled';
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      and.push({
        $or: [
          { bookingRef: regex },
          { userName: regex },
          { userEmail: regex },
          { origin: regex },
          { destination: regex },
        ],
      });
    }
    if (and.length > 0) query.$and = and;

    const sort: 1 | -1 = phase === 'departed' ? -1 : 1;
    const bookings = await BookingModel.find(query)
      .sort(phase === 'all' || phase === 'cancelled' ? { createdAt: -1 } : { travelDate: sort, departureTime: sort })
      .lean();

    const serialized = bookings.map((b) => serializeBooking(b));
    const visible = serialized.filter(
      (b) => phase === 'all' || getBookingPhase(b as Booking, now) === phase
    );

    return NextResponse.json({
      bookings: phase === 'all' ? serialized : visible,
      counts,
      passengers,
      phase: (['upcoming', 'departed', 'cancelled', 'all'].includes(phase)
        ? phase
        : 'all') as BookingPhase | 'all',
    });
  } catch (error) {
    return handleApiError(error);
  }
}
