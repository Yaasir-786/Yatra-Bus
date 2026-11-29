export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'blocked';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  bookingCount?: number;
}

export type BusType = 'AC' | 'Non-AC' | 'Sleeper';
export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

export interface Bus {
  id: string;
  busName: string;
  busNumber: string;
  busType: BusType;
  totalSeats: number;
  amenities: string[];
}

export interface Schedule {
  id: string;
  busId: string;
  busName: string;
  busNumber: string;
  busType: BusType;
  origin: string;
  destination: string;
  travelDate?: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  fare: number;
  totalSeats: number;
  bookedSeats: string[];
  operatingDays: DayOfWeek[];
  serviceId?: string;
  isReturnLeg?: boolean;
  arrivalDayOffset?: number;
  /** Server-computed: departure already passed in IST (same-day searches). */
  departed?: boolean;
}

export interface ServiceReturnLeg {
  enabled: boolean;
  departureTime?: string;
  arrivalTime?: string;
  arrivalDayOffset?: number;
  fare?: number;
}

export interface RouteService {
  id: string;
  busId: string;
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
  return: ServiceReturnLeg;
  startDate: string;
  active: boolean;
  createdAt: string;
}

export interface SearchResult {
  trip: Schedule;
  returnTrip?: Schedule;
}

export type PassengerGender = 'Male' | 'Female' | 'Other';

export interface Passenger {
  name: string;
  age: number;
  gender: PassengerGender;
  seatNumber: string;
}

export type BookingStatus = 'confirmed' | 'cancelled';
export type BookingPhase = 'upcoming' | 'departed' | 'cancelled';

export interface Booking {
  id: string;
  bookingRef: string;
  userId: string;
  userName: string;
  userEmail: string;
  scheduleId: string;
  busName: string;
  busNumber: string;
  origin: string;
  destination: string;
  travelDate?: string;
  departureTime: string;
  arrivalTime?: string;
  arrivalDayOffset?: number;
  passengers: Passenger[];
  totalAmount: number;
  status: BookingStatus;
  bookedAt: string;
  /** Server-computed lifecycle phase (upcoming / departed / cancelled). */
  phase: BookingPhase;
  passengerCount: number;
  departureAt: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface AuthActionResult {
  success: boolean;
  error?: string;
  code?: string;
  user?: User;
  redirectTo?: string;
}

export interface BookingActionResult {
  success: boolean;
  error?: string;
  code?: string;
  booking?: Booking;
  redirectTo?: string;
}

export interface AddBusScheduleInput {
  busName: string;
  busNumber: string;
  busType: BusType;
  totalSeats: number;
  amenities: string[];
  origin: string;
  destination: string;
  travelDate?: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset?: number;
  duration?: string;
  fare: number;
  operatingDays?: DayOfWeek[];
  startDate?: string;
  daysAhead?: number;
  // Return trip fields
  createReturn?: boolean;
  returnDate?: string;
  returnDepartureTime?: string;
  returnArrivalTime?: string;
  returnArrivalDayOffset?: number;
}

export interface PopularRoute {
  origin: string;
  destination: string;
  startingFare: number;
  duration: string;
  upcomingTrips: number;
  nextDate: string;
}

export interface AdminStats {
  totalUsers: number;
  blockedUsers: number;
  activeSchedules: number;
  totalRevenue: number;
  upcomingBookings: number;
  upcomingPassengers: number;
  departedBookings: number;
  departedPassengers: number;
  recentBookings: Booking[];
  recentDepartedBookings: Booking[];
}
