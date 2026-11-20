import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { PassengerType } from '../common/enums';
import { PoliciesService } from '../policies/policies.service';
import type { BaggagePolicy } from '../policies/schemas/policy.schema';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type {
  FlightBookingLegDto,
  FlightBookingSummaryDto,
  FlightPassengerBreakdownDto,
  SubmitFlightPassengerDetailsDto,
} from './dto/flight-passenger-details.dto';
import type { FlightSearchCabinDto } from './dto/search-flights.dto';
import {
  activeFlightAirline,
  flightCabinProjection,
  toFlightScheduleResponse,
  upcomingScheduledFlight,
} from './flight-read.util';
import type { FlightReadAirport, FlightScheduleRow } from './flight-read.util';
import {
  FLIGHT_PRICE_MINOR_UNITS,
  isFlightSearchPrice,
} from './flight-search-price.util';
import { Flight } from './schemas/flight.schema';

type SelectedCabin = FlightSearchCabinDto & {
  freeBaggageCount: number;
  maxBagWeightKg: number;
};
type FlightBookingRow = FlightScheduleRow & {
  departureAirportId: Types.ObjectId;
  arrivalAirportId: Types.ObjectId;
  airline: FlightBookingSummaryDto['outbound']['airline'];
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
type LegSummary = FlightBookingSummaryDto['outbound'];

export interface PreparedFlightPassengerDetails {
  outbound: SelectedLeg;
  return?: SelectedLeg;
  passengers: PassengerDetails[];
  seatedPassengers: number;
  baggageFee: number;
  currency: string;
  summary: FlightBookingSummaryDto;
}

@Injectable()
export class FlightPassengerDetailsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly policies: PoliciesService,
  ) {}

  async submit(
    dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightBookingSummaryDto> {
    return (await this.prepare(dto)).summary;
  }

  // Reuse before quoting or reserving seats. The prepared passengers contain private data.
  async prepare(
    dto: SubmitFlightPassengerDetailsDto,
    session?: ClientSession,
  ): Promise<PreparedFlightPassengerDetails> {
    const counts = { ADULT: 0, CHILD: 0, INFANT: 0 };
    for (const { type } of dto.passengers) counts[type] += 1;
    const { ADULT: adults, CHILD: children, INFANT: infants } = counts;
    if (adults === 0 || infants > adults) {
      throw new BadRequestException(
        'At least one adult is required, and infants cannot outnumber adults',
      );
    }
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

    const flightQuery = this.flights.aggregate<FlightBookingRow>([
      {
        $match: { _id: { $in: flightIds }, ...upcomingScheduledFlight(now) },
      },
      ...activeFlightAirline(this.airlines.collection.name),
      {
        $project: {
          airlineId: 1,
          airline: 1,
          flightNumber: 1,
          status: 1,
          departureAirportId: 1,
          arrivalAirportId: 1,
          departureTime: 1,
          arrivalTime: 1,
          departureLocalDate: 1,
          cabins: flightCabinProjection(true),
        },
      },
    ]);
    if (session) flightQuery.session(session);
    const flights = await flightQuery.exec();
    const seatedPassengers = adults + children;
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

    const extraBagFeeMinor = await this.getExtraBagFeeMinor(
      passengers,
      outbound,
      returnLeg,
    );
    const summary = await this.buildSummary(
      outbound,
      returnLeg,
      passengers,
      { adults, children, infants },
      extraBagFeeMinor,
      session,
    );
    return {
      outbound,
      ...(returnLeg && { return: returnLeg }),
      passengers,
      seatedPassengers,
      baggageFee: summary.baggageFee,
      currency: summary.currency,
      summary,
    };
  }

  private async buildSummary(
    outbound: SelectedLeg,
    returnLeg: SelectedLeg | undefined,
    passengers: PassengerDetails[],
    passengerBreakdown: FlightPassengerBreakdownDto,
    extraBagFeeMinor: number,
    session?: ClientSession,
  ): Promise<FlightBookingSummaryDto> {
    const { departureAirportId, arrivalAirportId } = outbound.flight;
    const airportQuery = this.airports
      .find({ _id: { $in: [departureAirportId, arrivalAirportId] } })
      .select('_id iata_code name time_zone')
      .lean<FlightReadAirport[]>();
    if (session) airportQuery.session(session);
    const airports = await airportQuery.exec();
    const origin = airports.find((airport) =>
      departureAirportId.equals(airport._id),
    );
    const destination = airports.find((airport) =>
      arrivalAirportId.equals(airport._id),
    );
    if (!origin || !destination)
      throw new NotFoundException('A selected flight airport is unavailable');

    const seatedPassengers =
      passengerBreakdown.adults + passengerBreakdown.children;
    const summarizeLeg = (
      { flight, cabin }: SelectedLeg,
      departure: FlightReadAirport,
      arrival: FlightReadAirport,
      baggageField: 'outboundExtraBagWeightsKg' | 'returnExtraBagWeightsKg',
    ) => {
      if (!isFlightSearchPrice(cabin.price) || cabin.price === 0) {
        throw new ConflictException('The selected cabin fare is unavailable');
      }
      const cabinFareMinor = Math.round(cabin.price * FLIGHT_PRICE_MINOR_UNITS);
      const infantFareMinor = Math.round(cabinFareMinor / 10);
      const basePriceMinor =
        seatedPassengers * cabinFareMinor +
        passengerBreakdown.infants * infantFareMinor;
      const extraBaggage = passengers.flatMap((passenger, index) => {
        const bagWeightsKg = passenger[baggageField];
        return bagWeightsKg.length
          ? [{ passengerNumber: index + 1, bagWeightsKg }]
          : [];
      });
      const baggageFeeMinor =
        extraBagFeeMinor *
        extraBaggage.reduce(
          (count, { bagWeightsKg }) => count + bagWeightsKg.length,
          0,
        );
      const { id: flightId, ...schedule } = toFlightScheduleResponse(
        flight,
        departure,
        arrival,
      );
      const leg: LegSummary = {
        ...schedule,
        airline: flight.airline,
        flightId,
        cabinId: cabin.id,
        cabinClass: cabin.cabinClass,
        freeBaggageCount: cabin.freeBaggageCount,
        maxBagWeightKg: cabin.maxBagWeightKg,
        extraBaggage,
        cabinFare: cabinFareMinor / FLIGHT_PRICE_MINOR_UNITS,
        infantFare: infantFareMinor / FLIGHT_PRICE_MINOR_UNITS,
        basePrice: basePriceMinor / FLIGHT_PRICE_MINOR_UNITS,
        baggageFee: baggageFeeMinor / FLIGHT_PRICE_MINOR_UNITS,
      };
      return { leg, basePriceMinor, baggageFeeMinor };
    };

    const first = summarizeLeg(
      outbound,
      origin,
      destination,
      'outboundExtraBagWeightsKg',
    );
    const second =
      returnLeg &&
      summarizeLeg(returnLeg, destination, origin, 'returnExtraBagWeightsKg');
    const basePriceMinor = first.basePriceMinor + (second?.basePriceMinor ?? 0);
    const baggageFeeMinor =
      first.baggageFeeMinor + (second?.baggageFeeMinor ?? 0);
    const totalMinor = basePriceMinor + baggageFeeMinor;
    if (!Number.isSafeInteger(totalMinor)) {
      throw new ConflictException(
        'The booking total exceeds the supported price range',
      );
    }
    return {
      outbound: first.leg,
      ...(second && { return: second.leg }),
      tripType: second ? 'ROUND_TRIP' : 'ONE_WAY',
      passengerBreakdown,
      passengerCount: passengers.length,
      seatedPassengers,
      basePrice: basePriceMinor / FLIGHT_PRICE_MINOR_UNITS,
      baggageFee: baggageFeeMinor / FLIGHT_PRICE_MINOR_UNITS,
      totalAmount: totalMinor / FLIGHT_PRICE_MINOR_UNITS,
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

  private async getExtraBagFeeMinor(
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
    return bagFeeMinor;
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
