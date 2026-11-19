import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const PUBLIC_SORT_VALUES = [
  'newest',
  'oldest',
  'title',
  'startDate',
] as const;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class PublicSearchQueryDto {
  @ApiPropertyOptional({
    description: 'Keyword searched in the itinerary title',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: 'EG', description: '2-letter country code' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{2}$/, { message: 'country must be a 2-letter code like EG' })
  country?: string;

  @ApiPropertyOptional({
    example: 'cairo',
    description: 'City key: the itinerary visits this city',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MaxLength(60)
  city?: string;

  @ApiPropertyOptional({ example: 3, description: 'Minimum number of days' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  minDays?: number;

  @ApiPropertyOptional({ example: 10, description: 'Maximum number of days' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  maxDays?: number;

  @ApiPropertyOptional({ enum: PUBLIC_SORT_VALUES, default: 'newest' })
  @IsOptional()
  @IsIn(PUBLIC_SORT_VALUES as unknown as string[])
  sort?: (typeof PUBLIC_SORT_VALUES)[number];

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 10, description: 'Max 50' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}
