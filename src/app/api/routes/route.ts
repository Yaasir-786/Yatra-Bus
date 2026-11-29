import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError } from '@/lib/auth-guard';
import { getPopularRoutes } from '@/lib/route-summary';
import { syncRouteServices } from '@/lib/service-sync';
import { getPausedServiceIds } from '@/lib/service-visibility';

export async function GET() {
  try {
    await connectDB();
    await syncRouteServices();
    const routes = await getPopularRoutes(12, await getPausedServiceIds());
    return NextResponse.json({ routes });
  } catch (error) {
    return handleApiError(error);
  }
}
