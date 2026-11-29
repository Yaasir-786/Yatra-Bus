import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { getBookableScheduleQuery } from '@/lib/schedule-query';
import { syncRouteServices } from '@/lib/service-sync';
import { getNowIST } from '@/lib/date-ist';
import UserModel from '@/models/User';
import ScheduleModel from '@/models/Schedule';
import BookingModel from '@/models/Booking';
import { serializeBooking } from '@/lib/serializers';

export async function GET() {
  try {
    await requireAdmin();
    await connectDB();
    await syncRouteServices();
    const now = getNowIST();

    const phaseGroup = [
      {
        $match: {
          status: 'confirmed',
          $or: [
            { travelDate: { $gt: now.date } },
            { travelDate: now.date, departureTime: { $gt: now.time } },
            { travelDate: '' },
            { travelDate: { $exists: false } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          bookings: { $sum: 1 },
          passengers: { $sum: { $size: '$passengers' } },
        },
      },
    ];
    const departedGroup = [
      {
        $match: {
          status: 'confirmed',
          $or: [
            { travelDate: { $lt: now.date } },
            { travelDate: now.date, departureTime: { $lte: now.time } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          bookings: { $sum: 1 },
          passengers: { $sum: { $size: '$passengers' } },
        },
      },
    ];

    const [
      totalUsers,
      blockedUsers,
      activeSchedules,
      revenueResult,
      upcomingRow,
      departedRow,
      recentUpcoming,
      recentDeparted,
    ] = await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments({ status: 'blocked' }),
      ScheduleModel.countDocuments(getBookableScheduleQuery()),
      BookingModel.aggregate<{ total: number }>([
        { $match: { status: 'confirmed' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      BookingModel.aggregate<{ bookings: number; passengers: number }>(phaseGroup),
      BookingModel.aggregate<{ bookings: number; passengers: number }>(departedGroup),
      BookingModel.find({
        status: 'confirmed',
        $or: [
          { travelDate: { $gt: now.date } },
          { travelDate: now.date, departureTime: { $gt: now.time } },
          { travelDate: '' },
          { travelDate: { $exists: false } },
        ],
      })
        .sort({ travelDate: 1, departureTime: 1 })
        .limit(8)
        .lean(),
      BookingModel.find({
        status: 'confirmed',
        $or: [
          { travelDate: { $lt: now.date } },
          { travelDate: now.date, departureTime: { $lte: now.time } },
        ],
      })
        .sort({ travelDate: -1, departureTime: -1 })
        .limit(8)
        .lean(),
    ]);

    const totalRevenue = revenueResult[0]?.total ?? 0;

    return NextResponse.json({
      totalUsers,
      blockedUsers,
      activeSchedules,
      totalRevenue,
      upcomingBookings: upcomingRow[0]?.bookings ?? 0,
      upcomingPassengers: upcomingRow[0]?.passengers ?? 0,
      departedBookings: departedRow[0]?.bookings ?? 0,
      departedPassengers: departedRow[0]?.passengers ?? 0,
      recentBookings: recentUpcoming.map(serializeBooking),
      recentDepartedBookings: recentDeparted.map(serializeBooking),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
