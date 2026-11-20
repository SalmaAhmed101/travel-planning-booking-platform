import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, Matches, Max, MaxLength, Min } from 'class-validator';

export enum FlightSeatLeg {
  OUTBOUND = 'OUTBOUND',
  RETURN = 'RETURN',
}

export class SelectFlightSeatDto {
  @ApiProperty({
    example: 1,
    minimum: 1,
    description: 'Position in the booking passenger list, starting at 1.',
  })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  passengerNumber: number;

  @ApiProperty({ enum: FlightSeatLeg, example: FlightSeatLeg.OUTBOUND })
  @IsEnum(FlightSeatLeg)
  leg: FlightSeatLeg;

  @ApiProperty({
    example: 'ECONOMY-2',
    description:
      'Cabin class followed by a seat number between 1 and that cabin’s capacity.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z_]+-[1-9]\d*$/)
  @MaxLength(32)
  seatNumber: string;
}

export class FlightSeatSelectionDto extends SelectFlightSeatDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  bookingId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  flightId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439013' })
  cabinId: string;
}
