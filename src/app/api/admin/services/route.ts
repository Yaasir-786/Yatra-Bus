import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { handleApiError, requireAdmin } from '@/lib/auth-guard';
import { syncRouteServices } from '@/lib/service-sync';
import RouteServiceModel from '@/models/RouteService';
import { serializeRouteService } from '@/lib/serializers';

export async function GET() {
  try {
    await requireAdmin();
    await connectDB();
    await syncRouteServices();
    const services = await RouteServiceModel.find({ active: true })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ services: services.map(serializeRouteService) });
  } catch (error) {
    return handleApiError(error);
  }
}
