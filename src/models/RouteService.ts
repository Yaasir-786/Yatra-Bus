import mongoose, { Document, Model, Schema, Types } from 'mongoose';
import { getTodayIST } from '@/lib/date-ist';
import { BusType, DAYS_OF_WEEK, DayOfWeek } from '@/types';

export interface IServiceReturn {
  enabled: boolean;
  departureTime?: string;
  arrivalTime?: string;
  arrivalDayOffset?: number;
  fare?: number;
}

export interface IRouteService extends Document {
  busId: Types.ObjectId;
  busName: string;
  busNumber: string;
  busType: BusType;
  totalSeats: number;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  duration: string;
  fare: number;
  operatingDays: DayOfWeek[];
  return: IServiceReturn;
  startDate: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ReturnSchema = new Schema<IServiceReturn>(
  {
    enabled: { type: Boolean, default: false },
    departureTime: { type: String, trim: true, default: '' },
    arrivalTime: { type: String, trim: true, default: '' },
    arrivalDayOffset: { type: Number, min: 0, max: 5, default: 0 },
    fare: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const RouteServiceSchema = new Schema<IRouteService>(
  {
    busId: { type: Schema.Types.ObjectId, ref: 'Bus', required: true },
    busName: { type: String, required: true, trim: true },
    busNumber: { type: String, required: true, uppercase: true, trim: true },
    busType: {
      type: String,
      enum: ['AC', 'Non-AC', 'Sleeper'],
      required: true,
    },
    totalSeats: { type: Number, required: true, min: 12, max: 60 },
    origin: { type: String, required: true, trim: true },
    destination: { type: String, required: true, trim: true },
    departureTime: { type: String, required: true, trim: true },
    arrivalTime: { type: String, required: true, trim: true },
    arrivalDayOffset: { type: Number, min: 0, max: 5, default: 0 },
    duration: { type: String, default: '4h 00m', trim: true },
    fare: { type: Number, required: true, min: 0 },
    operatingDays: {
      type: [String],
      enum: DAYS_OF_WEEK,
      default: [...DAYS_OF_WEEK],
    },
    return: { type: ReturnSchema, default: () => ({ enabled: false }) },
    startDate: { type: String, default: getTodayIST, trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

RouteServiceSchema.index({ active: 1, startDate: 1 });
RouteServiceSchema.index({ busId: 1, origin: 1, destination: 1, departureTime: 1 });

const RouteServiceModel: Model<IRouteService> =
  mongoose.models.RouteService ||
  mongoose.model<IRouteService>('RouteService', RouteServiceSchema);

export default RouteServiceModel;
