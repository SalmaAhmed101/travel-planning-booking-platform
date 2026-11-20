import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { PoliciesService } from '../policies/policies.service';
import type {
  BaggagePolicy,
  CancellationTier,
} from '../policies/schemas/policy.schema';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type { FlightDetailsDto } from './dto/flight-details.dto';
import {
  activeFlightAirline,
  FLIGHT_DURATION_MS,
  flightCabinProjection,
  toFlightScheduleResponse,
  upcomingScheduledFlight,
} from './flight-read.util';
import type { FlightReadAirport, FlightScheduleRow } from './flight-read.util';
import { Flight } from './schemas/flight.schema';

type FlightDetailsRow = FlightScheduleRow & {
  departureAirportId: Types.ObjectId;
  arrivalAirportId: Types.ObjectId;
  airline: FlightDetailsDto['airline'];
  durationMs: number;
  cabins: FlightDetailsDto['cabins'];
};

interface AirlineFlightPolicy {
  baggagePolicy?: Pick<
    BaggagePolicy,
    'extraBagFee' | 'maxExtraBags' | 'currency' | 'notes'
  > | null;
  cancellationTiers?: CancellationTier[];
  cancellationNotes?: string;
}

@Injectable()
export class FlightDetailsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly policies: PoliciesService,
  ) {}

  async findOne(id: Types.ObjectId): Promise<FlightDetailsDto> {
    const [flight] = await this.flights
      .aggregate<FlightDetailsRow>([
        {
          $match: { _id: id, ...upcomingScheduledFlight(new Date(Date.now())) },
        },
        ...activeFlightAirline(this.airlines.collection.name),
        {
          $project: {
            airlineId: 1,
            airline: 1,
            flightNumber: 1,
            departureAirportId: 1,
            arrivalAirportId: 1,
            departureTime: 1,
            arrivalTime: 1,
            departureLocalDate: 1,
            status: 1,
            durationMs: FLIGHT_DURATION_MS,
            cabins: flightCabinProjection(true),
          },
        },
      ])
      .exec();
    if (!flight) throw new NotFoundException('Flight not found');

    const airports = await this.airports
      .find({
        _id: { $in: [flight.departureAirportId, flight.arrivalAirportId] },
      })
      .select('_id iata_code name time_zone')
      .lean<FlightReadAirport[]>()
      .exec();
    const origin = airports.find((airport) =>
      flight.departureAirportId.equals(airport._id),
    );
    const destination = airports.find((airport) =>
      flight.arrivalAirportId.equals(airport._id),
    );
    if (!origin || !destination)
      throw new NotFoundException('Flight not found');

    const policy: AirlineFlightPolicy = await this.policies.getFor(
      'airline',
      flight.airlineId.toHexString(),
    );
    const baggage = policy.baggagePolicy;
    return {
      ...toFlightScheduleResponse(flight, origin, destination),
      airline: flight.airline,
      durationMinutes: flight.durationMs / 60_000,
      cabins: flight.cabins,
      extraBaggagePolicy: baggage
        ? {
            extraBagFee: baggage.extraBagFee,
            maxExtraBags: baggage.maxExtraBags,
            currency: baggage.currency,
            notes: baggage.notes ?? '',
          }
        : null,
      cancellationPolicy: {
        tiers: (policy.cancellationTiers ?? []).map((tier) => ({
          minDaysBefore: tier.minDaysBefore,
          refundPercentage: tier.refundPercentage,
          description: tier.description ?? '',
        })),
        notes: policy.cancellationNotes ?? '',
      },
    };
  }
}
