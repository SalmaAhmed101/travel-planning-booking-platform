import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import { PassengerType } from '../../common/enums';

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

class FlightBookingLegAllowanceDto extends FlightBookingLegDto {
  @ApiProperty({ example: 1 })
  freeBaggageCount: number;

  @ApiProperty({ example: 23 })
  maxBagWeightKg: number;
}

export class FlightPassengerDetailsResponseDto {
  @ApiProperty({ type: FlightBookingLegAllowanceDto })
  outbound: FlightBookingLegAllowanceDto;

  @ApiPropertyOptional({ type: FlightBookingLegAllowanceDto })
  return?: FlightBookingLegAllowanceDto;

  @ApiProperty({ example: 3 })
  passengerCount: number;

  @ApiProperty({ example: 2 })
  seatedPassengers: number;

  @ApiProperty({ example: 35 })
  baggageFee: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}
