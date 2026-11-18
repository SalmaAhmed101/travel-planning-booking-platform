import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { BookingStatus, BookingType } from '../../common/enums';

// ACC-17: read-only list, 10 per page (GEN-05)
export class AdminBookingsQueryDto {
  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ enum: BookingType })
  @IsOptional()
  @IsEnum(BookingType)
  type?: BookingType;

  @ApiPropertyOptional({ enum: BookingStatus })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @ApiPropertyOptional({
    description: 'Travel date from, inclusive (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({
    description: 'Travel date to, inclusive (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;
}
