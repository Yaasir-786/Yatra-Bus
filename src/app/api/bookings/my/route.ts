import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireActiveUser } from '@/lib/auth-guard';
import { getNowIST } from '@/lib/date-ist';
import BookingModel from '@/models/Booking';
import { serializeBooking } from '@/lib/serializers';

export async function GET() {
  try {
    const user = await requireActiveUser();
    await connectDB();
    const now = getNowIST();
    const upcomingQuery = {
      $or: [
        { travelDate: { $gt: now.date } },
        { travelDate: now.date, departureTime: { $gt: now.time } },
      ],
    };
    const departedQuery = {
      $or: [
        { travelDate: { $lt: now.date } },
        { travelDate: now.date, departureTime: { $lte: now.time } },
      ],
    };

    const [all, upcoming, departed, cancelled] = await Promise.all([
      BookingModel.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
      BookingModel.countDocuments({ userId: user._id, status: 'confirmed', ...upcomingQuery }),
      BookingModel.countDocuments({ userId: user._id, status: 'confirmed', ...departedQuery }),
      BookingModel.countDocuments({ userId: user._id, status: 'cancelled' }),
    ]);

    return NextResponse.json({
      bookings: all.map(serializeBooking),
      counts: { upcoming, departed, cancelled, all: all.length },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
