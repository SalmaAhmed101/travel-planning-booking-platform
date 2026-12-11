import type { CABINS } from './search-query';

export type CabinClass = keyof typeof CABINS;

export interface ReferenceAirport {
  _id: string;
  iata_code: string;
  name: string;
  country_code: string;
  time_zone: string;
}

export interface FlightAirport {
  id: string;
  iataCode: string;
  name: string;
  timeZone: string;
}

export interface FlightCabin {
  id: string;
  cabinClass: CabinClass;
  availableSeats: number;
  price: number;
  currency: string;
}

interface SearchFare {
  amount: number;
  currency: string;
}

export interface FlightLeg {
  id: string;
  flightNumber: string;
  airline: { name: string; code: string; logoUrl?: string | null };
  departureAirport: FlightAirport;
  arrivalAirport: FlightAirport;
  departureTime: string;
  arrivalTime: string;
  cabins: FlightCabin[];
  searchFare?: SearchFare & { cabinId: string };
  durationMinutes?: number;
}

export interface FlightPair {
  outbound: FlightLeg;
  return: FlightLeg;
  searchFare?: SearchFare & { outboundCabinId: string; returnCabinId: string };
  durationMinutes?: number;
}

export interface FlightSearchPage {
  data: Array<FlightLeg | FlightPair>;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
