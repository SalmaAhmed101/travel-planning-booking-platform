import { BookingStatus, ProviderType } from '@/lib/types';

export type CheckoutBookingType = 'flight' | 'hotel';

export interface CancellationTier {
  minDaysBefore: number;
  refundPercentage: number;
  description?: string;
}

export interface BaggagePolicy {
  extraBagFee: number;
  extraKgFee: number;
  maxExtraBags: number;
  maxExtraWeightKg: number;
  currency: string;
  notes?: string;
}

export interface ProviderPolicyData {
  _id?: string;
  providerType: ProviderType;
  providerId: string;
  isDefault?: boolean;
  baggagePolicy?: BaggagePolicy | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  hotelNotes?: string;
  cancellationTiers: CancellationTier[];
  cancellationNotes?: string;
}

export interface BookingPoliciesResponse {
  bookingId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  providerType: ProviderType;
  providerId: string;
  policiesAccepted: boolean;
  policiesAcceptedAt: string | null;
  policies: ProviderPolicyData;
}

export interface BookingPassenger {
  firstName: string;
  lastName: string;
  type: 'ADULT' | 'CHILD' | 'INFANT';
  dateOfBirth?: string | null;
  passportNumber?: string | null;
  extraBags: number;
  extraWeightKg: number;
  seatNumber?: string | null;
}

export interface RefundRecord {
  _id: string;
  userId: string;
  bookingId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  paymentId: string;
  stripePaymentIntentId: string;
  stripeRefundId?: string;
  amount: number;
  currency: string;
  refundPercentage: number;
  status: 'PENDING' | 'REFUNDED' | 'FAILED';
  reason?: string;
  failureReason?: string | null;
  processedAt?: string | null;
  createdAt?: string;
}

export interface PaymentRecord {
  _id: string;
  userId: string;
  bookingId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  amount: number;
  currency: string;
  stripePaymentIntentId: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
  attempts: number;
  failureReason?: string | null;
  paidAt?: string | null;
  createdAt?: string;
}

export interface CreatePaymentResponse {
  paymentId: string;
  bookingId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  amount: number;
  currency: string;
  status: string;
  attempts?: number;
  stripePaymentIntentId: string;
  clientSecret: string | null;
}

export interface FlightBookingRecord {
  _id: string;
  userId: string;
  airlineId: string;
  airlineName?: string;
  flightId: string;
  returnFlightId?: string | null;
  holdId?: string | null;
  bookingReference?: string;
  status: BookingStatus;
  cabinClass: string;
  tripType: 'ONE_WAY' | 'ROUND_TRIP';
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  departureTimeZone?: string;
  arrivalTimeZone?: string;
  departureTime: string;
  arrivalTime?: string | null;
  returnDepartureTime?: string | null;
  returnArrivalTime?: string | null;
  passengers: BookingPassenger[];
  basePrice: number;
  baggageFee: number;
  totalAmount: number;
  currency: string;
  holdExpiresAt?: string | null;
  policiesAccepted: boolean;
  policiesAcceptedAt?: string | null;
  acceptedPolicySnapshot?: ProviderPolicyData | null;
  paymentId?: string | null;
  confirmedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  expiredAt?: string | null;
  cancellationReason?: string | null;
  cancelledBy?: 'USER' | 'AIRLINE' | 'SYSTEM' | null;
  refundId?: string | RefundRecord | null;
  createdAt?: string;
}

export interface BookedRoomItem {
  roomId: string;
  roomNumber?: string;
  type?: string;
  pricePerNight: number;
  nights: number;
  subtotal: number;
  adults?: number;
  childrenAges?: number[];
}

export interface HotelBookingRecord {
  _id: string;
  userId: string;
  hotelId: string;
  hotelName?: string;
  holdId?: string | null;
  bookingReference?: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  rooms: BookedRoomItem[];
  totalAmount: number;
  currency: string;
  holdExpiresAt?: string | null;
  policiesAccepted: boolean;
  policiesAcceptedAt?: string | null;
  acceptedPolicySnapshot?: ProviderPolicyData | null;
  paymentId?: string | null;
  confirmedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  expiredAt?: string | null;
  cancellationReason?: string | null;
  cancelledBy?: 'USER' | 'HOTEL' | 'SYSTEM' | null;
  refundId?: string | RefundRecord | null;
  createdAt?: string;
}

export interface RefundPreviewResponse {
  bookingId: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  canCancel: boolean;
  reason: string | null;
  totalAmount: number;
  currency: string;
  daysRemaining: number;
  refundPercentage: number;
  refundAmount: number;
  matchedTier: CancellationTier | null;
}

export function extractRefundId(
  refundId?: string | RefundRecord | null,
): string | null {
  if (!refundId) return null;
  return typeof refundId === 'string' ? refundId : refundId._id;
}