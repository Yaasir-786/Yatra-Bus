import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError } from '@/lib/auth-guard';
import { getNextDatesForRoute } from '@/lib/route-summary';
import { getPausedServiceIds } from '@/lib/service-visibility';

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const dates = await getNextDatesForRoute(
      searchParams.get('origin') ?? '',
      searchParams.get('destination') ?? '',
      8,
      await getPausedServiceIds()
    );
    return NextResponse.json({ dates });
  } catch (error) {
    return handleApiError(error);
  }
}
