import { Types } from 'mongoose';
import RouteServiceModel from '@/models/RouteService';

/** Paused routes keep their trips in MongoDB but hide them from public reads. */
export async function getPausedServiceIds(): Promise<string[]> {
  const docs = await RouteServiceModel.find({ active: false })
    .select('_id')
    .lean<{ _id: Types.ObjectId }[]>();
  return docs.map((doc) => doc._id.toString());
}

/** Query fragment: exclude paused services (legacy trips without serviceId stay visible). */
export function pausedServiceFilter(pausedIds: string[]): Record<string, unknown> {
  return {
    serviceId: {
      $nin: pausedIds.map((id) => new Types.ObjectId(id)),
    },
  };
}
