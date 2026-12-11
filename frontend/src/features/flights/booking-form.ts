import { z } from 'zod';
import type {
  BookingLeg,
  BookingSelection,
  BookingSubmission,
  PassengerType,
} from './booking-types';

export const passengerLabels: Record<PassengerType, string> = {
  ADULT: 'Adult',
  CHILD: 'Child',
  INFANT: 'Infant',
};

export function extraBagsFor({ flight, cabin }: BookingLeg) {
  const policy = flight.extraBaggagePolicy;
  if (
    !policy ||
    policy.currency !== cabin.currency ||
    !Number.isFinite(policy.extraBagFee) ||
    policy.extraBagFee < 0 ||
    !Number.isSafeInteger(policy.maxExtraBags) ||
    policy.maxExtraBags < 1 ||
    !Number.isFinite(cabin.maxBagWeightKg) ||
    cabin.maxBagWeightKg <= 0
  )
    return null;
  return { ...policy, maxWeightKg: cabin.maxBagWeightKg };
}

const requiredText = (label: string) => z.string().trim().min(1, `Enter ${label}.`);

const passengerSchema = z.object({
  firstName: requiredText('the first name'),
  lastName: requiredText('the last name'),
  dateOfBirth: requiredText('the date of birth'),
  passportNumber: requiredText('the passport or ID number'),
  outboundBags: z.array(z.object({ weightKg: z.string() })),
  returnBags: z.array(z.object({ weightKg: z.string() })),
});
export type PassengerForm = { passengers: z.infer<typeof passengerSchema>[] };

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function birthdayAtAge(birth: string, age: number) {
  const year = Number(birth.slice(0, 4)) + age;
  const prefix = String(year).padStart(4, '0');
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return birth.endsWith('-02-29') && !leap ? `${prefix}-02-28` : prefix + birth.slice(4);
}

export function passengerTypeOn(birth: string, departureDate: string): PassengerType {
  if (departureDate < birthdayAtAge(birth, 2)) return 'INFANT';
  return departureDate < birthdayAtAge(birth, 12) ? 'CHILD' : 'ADULT';
}

export function createPassengerSchema(
  selection: Pick<BookingSelection, 'outbound' | 'returnLeg' | 'passengerTypes'>,
  today = () => new Date().toISOString().slice(0, 10),
) {
  const { outbound, returnLeg, passengerTypes } = selection;
  const legs = [
    { leg: outbound, field: 'outboundBags' },
    { leg: returnLeg, field: 'returnBags' },
  ] as const;
  return z
    .object({
      passengers: z.array(passengerSchema).length(passengerTypes.length),
    })
    .superRefine(({ passengers }, ctx) => {
      passengers.forEach((passenger, index) => {
        const path = ['passengers', index];
        const birthPath = [...path, 'dateOfBirth'];
        const birth = passenger.dateOfBirth;
        if (!isCalendarDate(birth) || birth > today()) {
          ctx.addIssue({
            code: 'custom',
            path: birthPath,
            message: 'Enter a valid date of birth on or before today.',
          });
        } else {
          for (const { leg } of legs) {
            if (!leg) continue;
            const departureDate = leg.flight.departureLocalDate;
            if (
              birth > departureDate ||
              passengerTypeOn(birth, departureDate) !== passengerTypes[index]
            ) {
              ctx.addIssue({
                code: 'custom',
                path: birthPath,
                message: `This traveler must qualify as ${passengerLabels[passengerTypes[index]]?.toLowerCase() ?? 'the selected type'} on the ${leg.name} departure date (${departureDate}).`,
              });
              break;
            }
          }
        }

        for (const { leg, field } of legs) {
          const policy = leg ? extraBagsFor(leg) : null;
          const bags = passenger[field];
          if (bags.length > (policy?.maxExtraBags ?? 0)) {
            ctx.addIssue({
              code: 'custom',
              path: [...path, field],
              message: policy
                ? `Choose at most ${policy.maxExtraBags} extra bags.`
                : 'Extra bags are unavailable on this leg.',
            });
          }
          bags.forEach(({ weightKg }, bagIndex) => {
            const weight = Number(weightKg);
            if (
              policy &&
              (!weightKg.trim() ||
                !Number.isFinite(weight) ||
                weight <= 0 ||
                weight > policy.maxWeightKg)
            ) {
              ctx.addIssue({
                code: 'custom',
                path: [...path, field, bagIndex, 'weightKg'],
                message: `Enter a weight above 0 and up to ${policy.maxWeightKg} kg.`,
              });
            }
          });
        }
      });
    });
}

export function toBookingSubmission(
  selection: Pick<BookingSelection, 'outbound' | 'returnLeg' | 'passengerTypes'>,
  form: PassengerForm,
): BookingSubmission {
  const leg = ({ flight, cabin }: BookingLeg) => ({ flightId: flight.id, cabinId: cabin.id });
  return {
    outbound: leg(selection.outbound),
    ...(selection.returnLeg && { return: leg(selection.returnLeg) }),
    passengers: form.passengers.map(
      ({ firstName, lastName, dateOfBirth, passportNumber, outboundBags, returnBags }, index) => ({
        firstName,
        lastName,
        dateOfBirth,
        passportNumber,
        type: selection.passengerTypes[index],
        ...(outboundBags.length > 0 && {
          outboundExtraBagWeightsKg: outboundBags.map((bag) => Number(bag.weightKg)),
        }),
        ...(selection.returnLeg &&
          returnBags.length > 0 && {
            returnExtraBagWeightsKg: returnBags.map((bag) => Number(bag.weightKg)),
          }),
      }),
    ),
  };
}
