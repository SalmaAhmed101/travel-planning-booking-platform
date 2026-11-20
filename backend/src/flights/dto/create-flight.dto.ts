import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsMongoId, IsNotEmpty, IsString, Matches } from 'class-validator';
import { FLIGHT_LOCAL_DATE_TIME_PATTERN } from '../flight-time.util';

export class CreateFlightDto {
  @ApiProperty({
    example: 'MS777',
    description: 'Flight number, trimmed and normalized to uppercase.',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  flightNumber: string;

  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Departure airport ObjectId from FLT-02.',
  })
  @IsMongoId()
  departureAirportId: string;

  @ApiProperty({
    example: '507f1f77bcf86cd799439012',
    description: 'Arrival airport ObjectId from FLT-02.',
  })
  @IsMongoId()
  arrivalAirportId: string;

  @ApiProperty({
    example: '2027-07-01T14:00:00',
    description:
      'Departure airport local time as YYYY-MM-DDTHH:mm:ss, without an offset or time zone.',
  })
  @Matches(FLIGHT_LOCAL_DATE_TIME_PATTERN, {
    message: 'departureDateTime must use YYYY-MM-DDTHH:mm:ss',
  })
  departureDateTime: string;

  @ApiProperty({
    example: '2027-07-01T17:20:00',
    description:
      'Arrival airport local time as YYYY-MM-DDTHH:mm:ss, without an offset or time zone.',
  })
  @Matches(FLIGHT_LOCAL_DATE_TIME_PATTERN, {
    message: 'arrivalDateTime must use YYYY-MM-DDTHH:mm:ss',
  })
  arrivalDateTime: string;
}
