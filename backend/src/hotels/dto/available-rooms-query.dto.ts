import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class AvailableRoomsQueryDto {
  @ApiProperty({ example: '2026-12-28', description: 'Check-in date (first night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkIn must be a date in YYYY-MM-DD format' })
  checkIn: string;

  @ApiProperty({ example: '2027-01-03', description: 'Check-out date (not a night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkOut must be a date in YYYY-MM-DD format' })
  checkOut: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 10, description: 'Rooms per page (max 50)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 10;
}