import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { APP_CONSTANTS } from '../../common/constants/app.constants';
import { BookingStatus, CabinClass } from '../../common/enums';

export const FLIGHT_BOOKING_STATUSES = [
  BookingStatus.CONFIRMED,
  BookingStatus.CANCELLED,
] as const;

export class FlightBookingsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Math.floor(Number.MAX_SAFE_INTEGER / APP_CONSTANTS.PAGE_SIZE))
  page = 1;
}

class FlightListedPassengerDto {
  @ApiProperty({ example: 'Demo' })
  firstName: string;

  @ApiProperty({ example: 'Traveler' })
  lastName: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Stored seat number. Null for unassigned seats and return legs without a leg-specific assignment.',
  })
  seatNumber: string | null;
}

class FlightBookingListItemDto {
  @ApiProperty({ type: String, nullable: true, example: 'FLT-DEMO1' })
  bookingReference: string | null;

  @ApiProperty({ enum: FLIGHT_BOOKING_STATUSES })
  status: (typeof FLIGHT_BOOKING_STATUSES)[number];

  @ApiProperty({ enum: CabinClass })
  cabinClass: CabinClass;

  @ApiProperty({
    example: 1,
    description: 'Number of seated passengers. Infants do not occupy a seat.',
  })
  seats: number;

  @ApiProperty({ type: [FlightListedPassengerDto] })
  passengers: FlightListedPassengerDto[];
}

class FlightBookingAvailabilityDto {
  @ApiProperty({ enum: CabinClass })
  cabinClass: CabinClass;

  @ApiProperty({
    example: 12,
    description: 'Capacity minus booked and held seats, floored at zero.',
  })
  availableSeats: number;
}

export class FlightBookingsResponseDto {
  @ApiProperty({ type: [FlightBookingListItemDto] })
  items: FlightBookingListItemDto[];

  @ApiProperty({ type: [FlightBookingAvailabilityDto] })
  cabins: FlightBookingAvailabilityDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: APP_CONSTANTS.PAGE_SIZE })
  pageSize: number;

  @ApiProperty({ example: 15 })
  total: number;

  @ApiProperty({ example: 2 })
  totalPages: number;
}
