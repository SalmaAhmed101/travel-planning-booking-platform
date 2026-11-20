import type { PipelineStage } from 'mongoose';

export const FLIGHT_PRICE_MINOR_UNITS = 100;

export interface FlightSearchPriceCriteria {
  currency: string;
  minMinor?: number;
  maxMinor?: number;
}

export function isFlightSearchPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value === Number(value.toFixed(2)) &&
    Number.isSafeInteger(Math.round(value * FLIGHT_PRICE_MINOR_UNITS))
  );
}

export function flightSearchFareStages(
  {
    minMinor = 0,
    maxMinor = Number.MAX_SAFE_INTEGER,
  }: FlightSearchPriceCriteria,
  roundTrip: boolean,
): PipelineStage[] {
  const toMinorUnits = (field: string) => ({
    $round: [{ $multiply: [field, FLIGHT_PRICE_MINOR_UNITS] }, 0],
  });
  // Each leg has at most one cabin per class. Compare the eligible cabin
  // combinations within the pair without unwinding them into duplicate rows.
  const options = roundTrip
    ? {
        $reduce: {
          input: '$cabins',
          initialValue: [],
          in: {
            $concatArrays: [
              '$$value',
              {
                $map: {
                  input: '$returnLeg.cabins',
                  as: 'returnCabin',
                  in: {
                    amountMinor: {
                      $add: [
                        toMinorUnits('$$this.price'),
                        toMinorUnits('$$returnCabin.price'),
                      ],
                    },
                    cabinId: '$$this.id',
                    returnCabinId: '$$returnCabin.id',
                  },
                },
              },
            ],
          },
        },
      }
    : {
        $map: {
          input: '$cabins',
          as: 'cabin',
          in: {
            amountMinor: toMinorUnits('$$cabin.price'),
            cabinId: '$$cabin.id',
          },
        },
      };

  return [
    {
      $set: {
        searchFare: {
          $reduce: {
            input: {
              $filter: {
                input: options,
                as: 'fare',
                cond: {
                  $and: [
                    { $gte: ['$$fare.amountMinor', minMinor] },
                    { $lte: ['$$fare.amountMinor', maxMinor] },
                  ],
                },
              },
            },
            initialValue: null,
            in: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$$value', null] },
                    { $lt: ['$$this.amountMinor', '$$value.amountMinor'] },
                  ],
                },
                '$$this',
                '$$value',
              ],
            },
          },
        },
      },
    },
    { $match: { 'searchFare.amountMinor': { $exists: true } } },
  ];
}
