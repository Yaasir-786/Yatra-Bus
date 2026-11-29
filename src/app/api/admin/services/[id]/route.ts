import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { getNowIST } from '@/lib/date-ist';
import { syncRouteServices } from '@/lib/service-sync';
import { serializeRouteService } from '@/lib/serializers';
import BookingModel from '@/models/Booking';
import RouteServiceModel from '@/models/RouteService';
import ScheduleModel from '@/models/Schedule';

/** Future confirmed bookings for a service (kept valid when paused). */
async function upcomingBookingCount(serviceId: mongoose.Types.ObjectId) {
  const now = getNowIST();
  const ids = (
    await ScheduleModel.find({
      serviceId,
      $or: [
        { travelDate: { $gt: now.date } },
        { travelDate: now.date, departureTime: { $gt: now.time } },
      ],
    })
      .select('_id')
      .lean<{ _id: mongoose.Types.ObjectId }[]>()
  ).map((t) => t._id);
  return ids.length
    ? BookingModel.countDocuments({ scheduleId: { $in: ids }, status: 'confirmed' })
    : 0;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid service ID.' }, { status: 400 });
    }
    await connectDB();
    const service = await RouteServiceModel.findById(id).lean();
    if (!service) {
      return NextResponse.json({ error: 'Route service not found.' }, { status: 404 });
    }
    return NextResponse.json({
      service: serializeRouteService(service),
      upcomingBookings: await upcomingBookingCount(service._id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/** Pause / resume a route without deleting trips or cancelling bookings. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid service ID.' }, { status: 400 });
    }
    const body = (await request.json()) as { active?: unknown };
    if (typeof body.active !== 'boolean') {
      return NextResponse.json(
        { error: 'active must be a boolean.' },
        { status: 400 }
      );
    }
    await connectDB();
    const service = await RouteServiceModel.findByIdAndUpdate(
      id,
      { $set: { active: body.active } },
      { new: true }
    ).lean();
    if (!service) {
      return NextResponse.json({ error: 'Route service not found.' }, { status: 404 });
    }
    if (body.active) {
      await syncRouteServices({ force: true, runMigration: false });
    }
    return NextResponse.json({
      service: serializeRouteService(service),
      upcomingBookings: await upcomingBookingCount(service._id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid service ID.' }, { status: 400 });
    }

    await connectDB();
    const service = await RouteServiceModel.findById(id).lean();
    if (!service) {
      return NextResponse.json({ error: 'Route service not found.' }, { status: 404 });
    }

    const now = getNowIST();
    const futureTrips = await ScheduleModel.find({
      serviceId: service._id,
      $or: [
        { travelDate: { $gt: now.date } },
        { travelDate: now.date, departureTime: { $gt: now.time } },
      ],
    })
      .select('_id')
      .lean<{ _id: mongoose.Types.ObjectId }[]>();
    const ids = futureTrips.map((t) => t._id);

    const confirmedCount = ids.length
      ? await BookingModel.countDocuments({
          scheduleId: { $in: ids },
          status: 'confirmed',
        })
      : 0;

    const force = new URL(request.url).searchParams.get('force') === 'true';
    if (confirmedCount > 0 && !force) {
      return NextResponse.json(
        {
          error: `Cancel the ${confirmedCount} confirmed booking${
            confirmedCount === 1 ? '' : 's'
          } first.`,
          confirmedBookings: confirmedCount,
        },
        { status: 409 }
      );
    }

    if (confirmedCount > 0) {
      await BookingModel.updateMany(
        { scheduleId: { $in: ids }, status: 'confirmed' },
        { $set: { status: 'cancelled' } }
      );
    }

    const deletedTrips = ids.length
      ? (await ScheduleModel.deleteMany({ _id: { $in: ids } })).deletedCount
      : 0;
    await RouteServiceModel.findByIdAndDelete(id);

    return NextResponse.json({
      success: true,
      deletedTrips,
      cancelledBookings: force ? confirmedCount : 0,
      keptPastTrips: true,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
