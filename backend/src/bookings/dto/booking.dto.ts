import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { BookingStatus } from '../../common/enums';

export enum BookingTimeFilter {
  UPCOMING = 'upcoming',
  PAST = 'past',
  CANCELLED = 'cancelled',
  ALL = 'all',
}

export class UserBookingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: BookingTimeFilter,
    default: BookingTimeFilter.ALL,
    description:
      'Filter bookings by lifecycle bucket (upcoming, past, cancelled, all)',
  })
  @IsOptional()
  @IsEnum(BookingTimeFilter)
  filter?: BookingTimeFilter = BookingTimeFilter.ALL;

  @ApiPropertyOptional({
    enum: BookingStatus,
    description: 'Optional exact booking status filter',
  })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;
}

export class CancelBookingDto {
  @ApiPropertyOptional({
    example: 'Change of travel plans',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AcceptPoliciesDto {
  @ApiProperty({
    example: true,
    description:
      'Must be true to confirm the user accepts the provider policies',
  })
  @IsBoolean()
  @Equals(true, {
    message:
      'You must explicitly accept the provider policies (accepted: true)',
  })
  accepted: boolean;
}
