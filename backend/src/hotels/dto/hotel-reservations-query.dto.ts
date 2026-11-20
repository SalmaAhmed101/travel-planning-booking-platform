import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';
import { BookingStatus } from '../../common/enums';

// Reservations a hotel moderator can see: paid ones (pending/expired holds are not reservations)
export const HOTEL_RESERVATION_STATUSES = [
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
  BookingStatus.CANCELLED,
] as const;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// HTL-22
export class HotelReservationsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ enum: HOTEL_RESERVATION_STATUSES })
  @IsOptional()
  @IsIn(HOTEL_RESERVATION_STATUSES)
  status?: (typeof HOTEL_RESERVATION_STATUSES)[number];

  @ApiPropertyOptional({
    description: 'Stays that end after this date (YYYY-MM-DD)',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must be a date in YYYY-MM-DD format' })
  from?: string;

  @ApiPropertyOptional({
    description: 'Stays that start on or before this date (YYYY-MM-DD)',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must be a date in YYYY-MM-DD format' })
  to?: string;
}
