import { getBookingPhase, getDepartureAtISO } from '@/lib/trip-utils';
import {
  Booking,
  Bus,
  DAYS_OF_WEEK,
  DayOfWeek,
  RouteService,
  Schedule,
  User,
} from '@/types';

export function serializeUser(
  doc: {
    _id: { toString(): string };
    name: string;
    email: string;
    phone: string;
    role: 'user' | 'admin';
    status: 'active' | 'blocked';
    createdAt?: Date | string;
  },
  bookingCount?: number
): User {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    role: doc.role,
    status: doc.status,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
    ...(typeof bookingCount === 'number' ? { bookingCount } : {}),
  };
}

export function serializeBus(doc: {
  _id: { toString(): string };
  busName: string;
  busNumber: string;
  busType: 'AC' | 'Non-AC' | 'Sleeper';
  totalSeats: number;
  amenities?: string[];
}): Bus {
  return {
    id: doc._id.toString(),
    busName: doc.busName,
    busNumber: doc.busNumber,
    busType: doc.busType,
    totalSeats: doc.totalSeats,
    amenities: doc.amenities ?? [],
  };
}

export function serializeSchedule(doc: {
  _id: { toString(): string };
  busId: { toString(): string };
  busName: string;
  busNumber: string;
  busType: 'AC' | 'Non-AC' | 'Sleeper';
  origin: string;
  destination: string;
  travelDate?: string;
  departureTime: string;
  arrivalTime: string;
  duration?: string;
  fare: number;
  totalSeats: number;
  bookedSeats?: string[];
  operatingDays?: string[];
  serviceId?: { toString(): string } | string | null;
  isReturnLeg?: boolean;
  arrivalDayOffset?: number;
}): Schedule {
  const validDays = (doc.operatingDays ?? []).filter((d): d is DayOfWeek =>
    (DAYS_OF_WEEK as readonly string[]).includes(d)
  );
  return {
    id: doc._id.toString(),
    busId: doc.busId.toString(),
    busName: doc.busName,
    busNumber: doc.busNumber,
    busType: doc.busType,
    origin: doc.origin,
    destination: doc.destination,
    travelDate: doc.travelDate ?? '',
    departureTime: doc.departureTime,
    arrivalTime: doc.arrivalTime,
    duration: doc.duration ?? '4h 00m',
    fare: doc.fare,
    totalSeats: doc.totalSeats,
    bookedSeats: doc.bookedSeats ?? [],
    operatingDays: validDays.length > 0 ? validDays : [...DAYS_OF_WEEK],
    ...(doc.serviceId
      ? { serviceId: doc.serviceId.toString() }
      : {}),
    isReturnLeg: Boolean(doc.isReturnLeg),
    arrivalDayOffset: doc.arrivalDayOffset ?? 0,
  };
}

export function serializeRouteService(doc: {
  _id: { toString(): string };
  busId: { toString(): string };
  busName: string;
  busNumber: string;
  busType: 'AC' | 'Non-AC' | 'Sleeper';
  totalSeats: number;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset?: number;
  duration?: string;
  fare: number;
  operatingDays?: string[];
  return?: {
    enabled?: boolean;
    departureTime?: string;
    arrivalTime?: string;
    arrivalDayOffset?: number;
    fare?: number;
  };
  startDate?: string;
  active?: boolean;
  createdAt?: Date | string;
}): RouteService {
  const validDays = (doc.operatingDays ?? []).filter((d): d is DayOfWeek =>
    (DAYS_OF_WEEK as readonly string[]).includes(d)
  );
  return {
    id: doc._id.toString(),
    busId: doc.busId.toString(),
    busName: doc.busName,
    busNumber: doc.busNumber,
    busType: doc.busType,
    totalSeats: doc.totalSeats,
    origin: doc.origin,
    destination: doc.destination,
    departureTime: doc.departureTime,
    arrivalTime: doc.arrivalTime,
    arrivalDayOffset: doc.arrivalDayOffset ?? 0,
    duration: doc.duration ?? '4h 00m',
    fare: doc.fare,
    operatingDays: validDays.length > 0 ? validDays : [...DAYS_OF_WEEK],
    return: {
      enabled: Boolean(doc.return?.enabled),
      departureTime: doc.return?.departureTime ?? '',
      arrivalTime: doc.return?.arrivalTime ?? '',
      arrivalDayOffset: doc.return?.arrivalDayOffset ?? 0,
      fare: doc.return?.fare ?? 0,
    },
    startDate: doc.startDate ?? '',
    active: doc.active !== false,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export function serializeBooking(doc: {
  _id: { toString(): string };
  bookingRef: string;
  userId: { toString(): string };
  userName: string;
  userEmail: string;
  scheduleId: { toString(): string };
  busName: string;
  busNumber: string;
  origin: string;
  destination: string;
  travelDate: string;
  departureTime: string;
  arrivalTime?: string;
  arrivalDayOffset?: number;
  passengers: Booking['passengers'];
  totalAmount: number;
  status: 'confirmed' | 'cancelled';
  createdAt?: Date | string;
}): Booking {
  return {
    id: doc._id.toString(),
    bookingRef: doc.bookingRef,
    userId: doc.userId.toString(),
    userName: doc.userName,
    userEmail: doc.userEmail,
    scheduleId: doc.scheduleId.toString(),
    busName: doc.busName,
    busNumber: doc.busNumber,
    origin: doc.origin,
    destination: doc.destination,
    travelDate: doc.travelDate,
    departureTime: doc.departureTime,
    arrivalTime: doc.arrivalTime,
    arrivalDayOffset: doc.arrivalDayOffset ?? 0,
    passengers: doc.passengers,
    totalAmount: doc.totalAmount,
    status: doc.status,
    bookedAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
    phase: getBookingPhase(doc),
    passengerCount: doc.passengers.length,
    departureAt: getDepartureAtISO(doc.travelDate, doc.departureTime),
  };
}
