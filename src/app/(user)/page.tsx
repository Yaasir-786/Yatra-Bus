import React from 'react';
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import ScheduleModel from '@/models/Schedule';
import { serializeSchedule } from '@/lib/serializers';
import { getBookableScheduleQuery } from '@/lib/schedule-query';
import { getPopularRoutes } from '@/lib/route-summary';
import { getPausedServiceIds } from '@/lib/service-visibility';
import HomeClient from '@/components/HomeClient';
import { PopularRoute, Schedule } from '@/types';

export const dynamic = 'force-dynamic';

interface InitialData {
  schedules: Schedule[];
  routes: PopularRoute[];
}

const EMPTY: InitialData = { schedules: [], routes: [] };

async function fetchInitialData(): Promise<InitialData> {
  await connectDB();
  const pausedIds = await getPausedServiceIds();
  const query: Record<string, unknown> = getBookableScheduleQuery();
  if (pausedIds.length > 0) {
    query.serviceId = {
      $nin: pausedIds.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)),
    };
  }
  const [docs, routes] = await Promise.all([
    ScheduleModel.find(query)
      .sort({ travelDate: 1, departureTime: 1 })
      .lean(),
    getPopularRoutes(12, pausedIds),
  ]);
  return { schedules: docs.map(serializeSchedule), routes };
}

export default async function HomePage() {
  let initial: InitialData = EMPTY;

  try {
    initial = await Promise.race([
      fetchInitialData(),
      new Promise<InitialData>((resolve) => {
        setTimeout(() => resolve(EMPTY), 3000);
      }),
    ]);
  } catch (error) {
    console.error('HomePage initial data fetch error:', error);
  }

  return (
    <HomeClient
      initialSchedules={initial.schedules}
      initialRoutes={initial.routes}
    />
  );
}
