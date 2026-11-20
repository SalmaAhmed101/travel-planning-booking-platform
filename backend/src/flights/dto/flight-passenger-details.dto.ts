import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDefined,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsPositive,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CabinClass, PassengerType } from '../../common/enums';
import { FlightSearchResultDto } from './search-flights.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class FlightBookingLegDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  flightId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  @IsMongoId()
  cabinId: string;
}

class FlightBookingPassengerDto {
  @ApiProperty({ writeOnly: true })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ writeOnly: true })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({
    writeOnly: true,
    description: 'Date of birth in YYYY-MM-DD format.',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateOfBirth must use YYYY-MM-DD format',
  })
  dateOfBirth: string;

  @ApiProperty({ enum: PassengerType })
  @IsEnum(PassengerType)
  type: PassengerType;

  @ApiProperty({
    writeOnly: true,
    description: 'Passport or national ID number.',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  passportNumber: string;

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Weights in kilograms of bags beyond the included outbound allowance.',
  })
  @ValidateIf((_passenger, value) => value !== undefined)
  @IsArray()
  @IsNumber({}, { each: true })
  @IsPositive({ each: true })
  outboundExtraBagWeightsKg?: number[];

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Weights in kilograms of bags beyond the included return allowance.',
  })
  @ValidateIf((_passenger, value) => value !== undefined)
  @IsArray()
  @IsNumber({}, { each: true })
  @IsPositive({ each: true })
  returnExtraBagWeightsKg?: number[];
}

export class SubmitFlightPassengerDetailsDto {
  @ApiProperty({ type: FlightBookingLegDto })
  @IsDefined()
  @IsObject()
  @Type(() => FlightBookingLegDto)
  @ValidateNested()
  outbound: FlightBookingLegDto;

  @ApiPropertyOptional({ type: FlightBookingLegDto })
  @ValidateIf((_submission, value) => value !== undefined)
  @IsObject()
  @Type(() => FlightBookingLegDto)
  @ValidateNested()
  return?: FlightBookingLegDto;

  @ApiProperty({ type: [FlightBookingPassengerDto] })
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => FlightBookingPassengerDto)
  @ValidateNested({ each: true })
  passengers: FlightBookingPassengerDto[];
}

class FlightExtraBaggageSelectionDto {
  @ApiProperty({
    example: 1,
    description: 'Position in the submitted passenger list, starting at 1.',
  })
  passengerNumber: number;

  @ApiProperty({
    type: [Number],
    example: [18],
    description: 'Selected extra bag weights in kilograms.',
  })
  bagWeightsKg: number[];
}

class FlightBookingSummaryLegDto extends OmitType(FlightSearchResultDto, [
  'id',
  'cabins',
  'searchFare',
  'durationMinutes',
] as const) {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  flightId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  cabinId: string;

  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @ApiProperty({
    example: 1,
    description: 'Included bag count from the selected cabin allowance.',
  })
  freeBaggageCount: number;

  @ApiProperty({
    example: 23,
    description: 'Cabin weight limit in kilograms per included or extra bag.',
  })
  maxBagWeightKg: number;

  @ApiProperty({ type: [FlightExtraBaggageSelectionDto] })
  extraBaggage: FlightExtraBaggageSelectionDto[];

  @ApiProperty({
    example: 200,
    description: 'Fare for each adult or child on this leg.',
  })
  cabinFare: number;

  @ApiProperty({
    example: 20,
    description:
      'Fare for each infant on this leg (10% of the cabin fare, rounded to cents).',
  })
  infantFare: number;

  @ApiProperty({
    example: 420,
    description: 'Sum of passenger fares for this leg.',
  })
  basePrice: number;

  @ApiProperty({
    example: 35,
    description: 'Total extra-baggage fee for this leg.',
  })
  baggageFee: number;
}

export class FlightPassengerBreakdownDto {
  @ApiProperty({ example: 1 })
  adults: number;

  @ApiProperty({ example: 1 })
  children: number;

  @ApiProperty({ example: 1 })
  infants: number;
}

export class FlightBookingSummaryDto {
  @ApiProperty({ type: FlightBookingSummaryLegDto })
  outbound: FlightBookingSummaryLegDto;

  @ApiPropertyOptional({ type: FlightBookingSummaryLegDto })
  return?: FlightBookingSummaryLegDto;

  @ApiProperty({ enum: ['ONE_WAY', 'ROUND_TRIP'], example: 'ONE_WAY' })
  tripType: 'ONE_WAY' | 'ROUND_TRIP';

  @ApiProperty({ type: FlightPassengerBreakdownDto })
  passengerBreakdown: FlightPassengerBreakdownDto;

  @ApiProperty({ example: 3 })
  passengerCount: number;

  @ApiProperty({ example: 2 })
  seatedPassengers: number;

  @ApiProperty({
    example: 420,
    description: 'Sum of passenger fares across all legs before extra baggage.',
  })
  basePrice: number;

  @ApiProperty({
    example: 35,
    description: 'Sum of extra-baggage fees across all legs.',
  })
  baggageFee: number;

  @ApiProperty({
    example: 455,
    description:
      'Preview of the full party total in currency major units. The price locks when a booking is created during the hold step.',
  })
  totalAmount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}
