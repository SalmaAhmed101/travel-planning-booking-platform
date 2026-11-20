import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, Types } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { PassengerType } from '../common/enums';
import { PoliciesService } from '../policies/policies.service';
import type { BaggagePolicy } from '../policies/schemas/policy.schema';
import type {
  FlightBookingLegDto,
  FlightPassengerDetailsResponseDto,
  SubmitFlightPassengerDetailsDto,
} from './dto/flight-passenger-details.dto';
import type { FlightSearchCabinDto } from './dto/search-flights.dto';
import {
  activeFlightAirline,
  flightCabinProjection,
  upcomingScheduledFlight,
} from './flight-read.util';
import { FLIGHT_PRICE_MINOR_UNITS } from './flight-search-price.util';
import { Flight } from './schemas/flight.schema';

type SelectedCabin = FlightSearchCabinDto & {
  freeBaggageCount: number;
  maxBagWeightKg: number;
};
type FlightBookingRow = Pick<
  Flight,
  | 'airlineId'
  | 'departureAirportId'
  | 'arrivalAirportId'
  | 'departureTime'
  | 'arrivalTime'
  | 'departureLocalDate'
> & {
  _id: Types.ObjectId;
  cabins: SelectedCabin[];
};
type SelectedLeg = { flight: FlightBookingRow; cabin: SelectedCabin };
type SubmittedPassenger = SubmitFlightPassengerDetailsDto['passengers'][number];
type PassengerDetails = SubmittedPassenger & {
  outboundExtraBagWeightsKg: number[];
  returnExtraBagWeightsKg: number[];
};
type ExtraBaggagePolicy = Pick<
  BaggagePolicy,
  'extraBagFee' | 'maxExtraBags' | 'currency'
>;

export interface PreparedFlightPassengerDetails {
  outbound: SelectedLeg;
  return?: SelectedLeg;
  passengers: PassengerDetails[];
  seatedPassengers: number;
  baggageFee: number;
  currency: string;
}

@Injectable()
export class FlightPassengerDetailsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly policies: PoliciesService,
  ) {}

  async submit(
    dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightPassengerDetailsResponseDto> {
    const prepared = await this.prepare(dto);
    const summarize = ({ flight, cabin }: SelectedLeg) => ({
      flightId: flight._id.toHexString(),
      cabinId: cabin.id,
      freeBaggageCount: cabin.freeBaggageCount,
      maxBagWeightKg: cabin.maxBagWeightKg,
    });
    return {
      outbound: summarize(prepared.outbound),
      ...(prepared.return && { return: summarize(prepared.return) }),
      passengerCount: prepared.passengers.length,
      seatedPassengers: prepared.seatedPassengers,
      baggageFee: prepared.baggageFee,
      currency: prepared.currency,
    };
  }

  // Reuse before quoting or reserving seats. The prepared passengers contain private data.
  async prepare(
    dto: SubmitFlightPassengerDetailsDto,
  ): Promise<PreparedFlightPassengerDetails> {
    const adults = dto.passengers.filter(
      ({ type }) => type === PassengerType.ADULT,
    ).length;
    const infants = dto.passengers.filter(
      ({ type }) => type === PassengerType.INFANT,
    ).length;
    if (adults === 0 || infants > adults) {
      throw new BadRequestException(
        'At least one adult is required, and infants cannot outnumber adults',
      );
    }
    const seatedPassengers = dto.passengers.length - infants;
    const now = new Date(Date.now());
    const flightIds = [new Types.ObjectId(dto.outbound.flightId)];
    if (dto.return) {
      const returnId = new Types.ObjectId(dto.return.flightId);
      if (flightIds[0].equals(returnId)) {
        throw new BadRequestException(
          'Outbound and return flights must be different',
        );
      }
      flightIds.push(returnId);
    }

    const flights = await this.flights
      .aggregate<FlightBookingRow>([
        {
          $match: { _id: { $in: flightIds }, ...upcomingScheduledFlight(now) },
        },
        ...activeFlightAirline(this.airlines.collection.name),
        {
          $project: {
            airlineId: 1,
            departureAirportId: 1,
            arrivalAirportId: 1,
            departureTime: 1,
            arrivalTime: 1,
            departureLocalDate: 1,
            cabins: flightCabinProjection(true),
          },
        },
      ])
      .exec();
    const outbound = this.selectLeg(
      flights,
      dto.outbound,
      'Outbound',
      seatedPassengers,
    );
    const returnLeg = dto.return
      ? this.selectLeg(flights, dto.return, 'Return', seatedPassengers)
      : undefined;
    if (returnLeg) this.validateRoundTrip(outbound, returnLeg);

    const passengers = dto.passengers.map(
      (passenger, index): PassengerDetails => {
        const number = index + 1;
        this.validatePassengerType(
          passenger,
          outbound.flight.departureLocalDate,
          now,
          number,
        );
        if (returnLeg)
          this.validatePassengerType(
            passenger,
            returnLeg.flight.departureLocalDate,
            now,
            number,
          );
        const returnExtraBagWeightsKg = passenger.returnExtraBagWeightsKg ?? [];
        if (!returnLeg && returnExtraBagWeightsKg.length > 0) {
          throw new BadRequestException(
            `Passenger ${number} has extra bags for a missing return flight`,
          );
        }
        return {
          firstName: passenger.firstName,
          lastName: passenger.lastName,
          dateOfBirth: passenger.dateOfBirth,
          type: passenger.type,
          passportNumber: passenger.passportNumber,
          outboundExtraBagWeightsKg: passenger.outboundExtraBagWeightsKg ?? [],
          returnExtraBagWeightsKg,
        };
      },
    );

    const baggageFee = await this.baggageFee(passengers, outbound, returnLeg);
    return {
      outbound,
      ...(returnLeg && { return: returnLeg }),
      passengers,
      seatedPassengers,
      baggageFee,
      currency: outbound.cabin.currency,
    };
  }

  private selectLeg(
    flights: FlightBookingRow[],
    selection: FlightBookingLegDto,
    label: 'Outbound' | 'Return',
    seatedPassengers: number,
  ): SelectedLeg {
    const flight = flights.find((row) => row._id.equals(selection.flightId));
    if (!flight) throw new NotFoundException(`${label} flight is unavailable`);
    const cabin = flight.cabins.find(
      (row) => row.id === selection.cabinId.toLowerCase(),
    );
    if (!cabin)
      throw new NotFoundException(
        `${label} cabin is unavailable on this flight`,
      );
    if (cabin.availableSeats < seatedPassengers) {
      throw new ConflictException(
        `${label} cabin has insufficient seats for the party`,
      );
    }
    return { flight, cabin };
  }

  private validateRoundTrip(
    outbound: SelectedLeg,
    returnLeg: SelectedLeg,
  ): void {
    const { flight: first, cabin: firstCabin } = outbound;
    const { flight: second, cabin: secondCabin } = returnLeg;
    if (
      !first.airlineId.equals(second.airlineId) ||
      !first.departureAirportId.equals(second.arrivalAirportId) ||
      !first.arrivalAirportId.equals(second.departureAirportId) ||
      second.departureTime <= first.arrivalTime
    ) {
      throw new BadRequestException(
        'Return must reverse the outbound route on the same airline and depart after arrival',
      );
    }
    if (firstCabin.cabinClass !== secondCabin.cabinClass) {
      throw new BadRequestException('Both legs must use the same cabin class');
    }
    if (firstCabin.currency !== secondCabin.currency) {
      throw new ConflictException(
        'The selected cabins use different currencies',
      );
    }
  }

  private validatePassengerType(
    passenger: SubmittedPassenger,
    departureLocalDate: string,
    now: Date,
    number: number,
  ): void {
    const birth = DateTime.fromISO(passenger.dateOfBirth, { zone: 'UTC' });
    const today = DateTime.fromJSDate(now, { zone: 'UTC' }).startOf('day');
    const departure = DateTime.fromISO(departureLocalDate, { zone: 'UTC' });
    if (!departure.isValid) {
      throw new ConflictException('The flight departure date is unavailable');
    }
    if (
      birth.toISODate() !== passenger.dateOfBirth ||
      birth > today ||
      birth > departure
    ) {
      throw new BadRequestException(
        `Passenger ${number} has an invalid date of birth`,
      );
    }
    const type =
      departure < birth.plus({ years: 2 })
        ? PassengerType.INFANT
        : departure < birth.plus({ years: 12 })
          ? PassengerType.CHILD
          : PassengerType.ADULT;
    if (passenger.type !== type) {
      throw new BadRequestException(
        `Passenger ${number} type does not match their age on the departure date`,
      );
    }
  }

  private async baggageFee(
    passengers: PassengerDetails[],
    outbound: SelectedLeg,
    returnLeg?: SelectedLeg,
  ): Promise<number> {
    const totalBags = passengers.reduce(
      (total, passenger) =>
        total +
        passenger.outboundExtraBagWeightsKg.length +
        passenger.returnExtraBagWeightsKg.length,
      0,
    );
    if (totalBags === 0) return 0;

    const policy: { baggagePolicy?: ExtraBaggagePolicy | null } =
      await this.policies.getFor(
        'airline',
        outbound.flight.airlineId.toHexString(),
      );
    const baggage = policy.baggagePolicy;
    if (!baggage)
      throw new BadRequestException(
        'Extra baggage is unavailable for the selected airline',
      );
    const bagFeeMinor = Math.round(
      baggage.extraBagFee * FLIGHT_PRICE_MINOR_UNITS,
    );
    const feeMinor = bagFeeMinor * totalBags;
    if (
      !Number.isSafeInteger(baggage.maxExtraBags) ||
      baggage.maxExtraBags < 0 ||
      !Number.isSafeInteger(feeMinor) ||
      baggage.extraBagFee < 0 ||
      baggage.currency !== outbound.cabin.currency
    ) {
      throw new ConflictException(
        'The airline baggage policy is unavailable in the selected currency',
      );
    }

    passengers.forEach((passenger, index) => {
      this.validateBagWeights(
        passenger.outboundExtraBagWeightsKg,
        outbound.cabin,
        baggage.maxExtraBags,
        index + 1,
        'outbound',
      );
      if (returnLeg) {
        this.validateBagWeights(
          passenger.returnExtraBagWeightsKg,
          returnLeg.cabin,
          baggage.maxExtraBags,
          index + 1,
          'return',
        );
      }
    });
    return feeMinor / FLIGHT_PRICE_MINOR_UNITS;
  }

  private validateBagWeights(
    weights: number[],
    cabin: SelectedCabin,
    maxExtraBags: number,
    number: number,
    leg: 'outbound' | 'return',
  ): void {
    if (weights.length > maxExtraBags) {
      throw new BadRequestException(
        `Passenger ${number} exceeds the extra bag count for the ${leg} leg`,
      );
    }
    if (weights.some((weight) => weight > cabin.maxBagWeightKg)) {
      throw new BadRequestException(
        `Passenger ${number} exceeds the extra bag weight limit for the ${leg} cabin`,
      );
    }
  }
}
