import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class AvailabilityQueryDto {
  @ApiProperty({ example: '2026-12-28', description: 'First night (inclusive), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'from must be a date in YYYY-MM-DD format' })
  from: string;

  @ApiProperty({ example: '2027-01-03', description: 'End of the range (exclusive), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'to must be a date in YYYY-MM-DD format' })
  to: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 10, default: 10, description: 'Rooms per page (max 50)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 10;
}