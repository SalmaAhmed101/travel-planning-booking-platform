import type { BookingStatus } from '@/lib/types';
import type { DetailsCabin, FlightDetails } from './details-data';
import type { CabinClass, FlightAirport } from './search-types';

export type PassengerType = 'ADULT' | 'CHILD' | 'INFANT';

export interface BookingLeg {
  name: 'outbound' | 'return';
  flight: FlightDetails;
  cabin: DetailsCabin;
}

export interface BookingSelection {
  outbound: BookingLeg;
  returnLeg?: BookingLeg;
  passengerTypes: PassengerType[];
  loginTarget: string;
}

interface LegSelection {
  flightId: string;
  cabinId: string;
}

export interface BookingSubmission {
  outbound: LegSelection;
  return?: LegSelection;
  passengers: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    passportNumber: string;
    type: PassengerType;
    outboundExtraBagWeightsKg?: number[];
    returnExtraBagWeightsKg?: number[];
  }[];
}

interface SummaryLeg extends LegSelection {
  airline: { name: string; code: string };
  flightNumber: string;
  departureAirport: FlightAirport;
  arrivalAirport: FlightAirport;
  departureTime: string;
  arrivalTime: string;
  cabinClass: CabinClass;
  freeBaggageCount: number;
  maxBagWeightKg: number;
  extraBaggage: { passengerNumber: number; bagWeightsKg: number[] }[];
  cabinFare: number;
  infantFare: number;
  basePrice: number;
  baggageFee: number;
}

interface BookingPrice {
  seatedPassengers: number;
  basePrice: number;
  baggageFee: number;
  totalAmount: number;
  currency: string;
}

export interface BookingSummary extends BookingPrice {
  outbound: SummaryLeg;
  return?: SummaryLeg;
  tripType: 'ONE_WAY' | 'ROUND_TRIP';
  passengerBreakdown: { adults: number; children: number; infants: number };
}

export interface FlightSeatHold extends BookingPrice {
  bookingId: string;
  holdId: string;
  status: Extract<BookingStatus, 'PENDING_PAYMENT'>;
  holdExpiresAt: string;
}
