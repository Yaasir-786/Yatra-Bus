import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { getNowIST } from '@/lib/date-ist';
import BookingModel from '@/models/Booking';
import ScheduleModel from '@/models/Schedule';

/** DELETE /api/admin/schedules?scope=past - remove only past, unbooked trips. */
export async function DELETE(request: NextRequest) {
  try {
    await requireAdmin();
    if (new URL(request.url).searchParams.get('scope') !== 'past') {
      return NextResponse.json(
        { error: 'Unknown delete scope.' },
        { status: 400 }
      );
    }

    await connectDB();
    const now = getNowIST();
    const pastDocs = await ScheduleModel.find({
      travelDate: { $ne: '' },
      $or: [
        { travelDate: { $lt: now.date } },
        { travelDate: now.date, departureTime: { $lte: now.time } },
      ],
    })
      .select('_id')
      .lean<{ _id: Types.ObjectId }[]>();

    const confirmedCounts = await Promise.all(
      pastDocs.map((doc) =>
        BookingModel.countDocuments({
          scheduleId: doc._id,
          status: 'confirmed',
        })
      )
    );

    const deletableIds = pastDocs
      .filter((_, index) => confirmedCounts[index] === 0)
      .map((doc) => doc._id);
    const skipped = pastDocs.length - deletableIds.length;

    if (deletableIds.length > 0) {
      await ScheduleModel.deleteMany({ _id: { $in: deletableIds } });
    }

    return NextResponse.json({
      success: true,
      deleted: deletableIds.length,
      skipped,
      message: `${deletableIds.length} expired trip${
        deletableIds.length === 1 ? '' : 's'
      } deleted. ${skipped} skipped because of confirmed bookings.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
