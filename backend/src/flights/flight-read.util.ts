import { DateTime } from 'luxon';
import type { PipelineStage, Types } from 'mongoose';
import { FlightStatus } from '../common/enums';
import type { Airport } from '../reference-data/schemas/reference-data.schema';
import type { Flight } from './schemas/flight.schema';

export type FlightReadAirport = Pick<
  Airport,
  'iata_code' | 'name' | 'time_zone'
> & {
  _id: Types.ObjectId;
};

export type FlightScheduleRow = Pick<
  Flight,
  | 'airlineId'
  | 'flightNumber'
  | 'departureTime'
  | 'arrivalTime'
  | 'departureLocalDate'
  | 'status'
> & { _id: Types.ObjectId };

export const FLIGHT_DURATION_MS = {
  $subtract: ['$arrivalTime', '$departureTime'],
};

export function upcomingScheduledFlight(now: Date) {
  return { status: FlightStatus.SCHEDULED, departureTime: { $gt: now } };
}

export function effectiveFlightStatus(
  { status, departureTime }: Pick<Flight, 'status' | 'departureTime'>,
  now: Date,
): FlightStatus {
  return status === FlightStatus.SCHEDULED && departureTime <= now
    ? FlightStatus.DEPARTED
    : status;
}

export function activeFlightAirline(
  collection: string,
): [PipelineStage.Lookup, PipelineStage.Unwind] {
  const publicBase = (
    process.env.PUBLIC_BASE_URL ||
    `http://localhost:${process.env.PORT || 3000}`
  ).replace(/\/+$/, '');

  return [
    {
      $lookup: {
        from: collection,
        localField: 'airlineId',
        foreignField: '_id',
        pipeline: [
          { $match: { isActive: true } },
          {
            $project: {
              _id: 0,
              name: 1,
              code: 1,
              logoUrl: {
                $cond: [
                  {
                    $regexMatch: {
                      input: { $ifNull: ['$logoFilename', ''] },
                      regex: '^https?://',
                      options: 'i',
                    },
                  },
                  '$logoFilename',
                  {
                    $cond: [
                      { $ne: [{ $ifNull: ['$logoFilename', ''] }, ''] },
                      {
                        $concat: [
                          publicBase,
                          '/uploads/airlines/',
                          '$logoFilename',
                        ],
                      },
                      null,
                    ],
                  },
                ],
              },
            },
          },
        ],
        as: 'airline',
      },
    },
    { $unwind: '$airline' },
  ];
}

export function flightCabinProjection(includeBaggage = false) {
  return {
    $map: {
      input: { $ifNull: ['$cabins', []] },
      as: 'cabin',
      in: {
        id: { $toString: '$$cabin._id' },
        cabinClass: '$$cabin.cabinClass',
        price: '$$cabin.price',
        currency: '$$cabin.currency',
        availableSeats: {
          $max: [
            0,
            {
              $subtract: [
                '$$cabin.seatCount',
                {
                  $add: [
                    { $ifNull: ['$$cabin.bookedSeats', 0] },
                    { $ifNull: ['$$cabin.heldSeats', 0] },
                  ],
                },
              ],
            },
          ],
        },
        ...(includeBaggage && {
          freeBaggageCount: '$$cabin.freeBaggageCount',
          maxBagWeightKg: '$$cabin.maxBagWeightKg',
        }),
      },
    },
  };
}

export function toFlightScheduleResponse(
  flight: FlightScheduleRow,
  origin: FlightReadAirport,
  destination: FlightReadAirport,
) {
  const airportSummary = (airport: FlightReadAirport) => ({
    id: airport._id.toHexString(),
    iataCode: airport.iata_code,
    name: airport.name,
    timeZone: airport.time_zone,
  });
  const localTime = (date: Date, airport: FlightReadAirport) =>
    DateTime.fromJSDate(date, { zone: airport.time_zone }).toISO({
      suppressMilliseconds: true,
    }) ?? date.toISOString();
  return {
    id: flight._id.toHexString(),
    flightNumber: flight.flightNumber,
    airlineId: flight.airlineId.toHexString(),
    status: flight.status,
    departureAirport: airportSummary(origin),
    arrivalAirport: airportSummary(destination),
    departureTime: flight.departureTime,
    arrivalTime: flight.arrivalTime,
    departureLocalDate: flight.departureLocalDate,
    departureLocalTime: localTime(flight.departureTime, origin),
    arrivalLocalTime: localTime(flight.arrivalTime, destination),
  };
}
