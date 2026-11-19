import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { CabinClass } from '../../common/enums';
import { HotelSortBy, SortOrder } from '../../hotels/dto/search-hotels.dto';

const upperTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

// ───────────── ITN-25: hotels for one city group ─────────────

export class ItineraryHotelsQueryDto {
  @ApiPropertyOptional({
    default: 1,
    description:
      'Which city group (stop) of the itinerary, 1-based. See "cityGroups" in the itinerary.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  group?: number;

  @ApiPropertyOptional({ default: 1, description: 'Total number of guests' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  guests?: number;

  @ApiPropertyOptional({ default: 1, description: 'Number of rooms wanted' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  rooms?: number;

  @ApiPropertyOptional({ description: 'Minimum price per night' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Maximum price per night' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ description: 'Minimum average rating, 1 to 5' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ enum: HotelSortBy })
  @IsOptional()
  @IsEnum(HotelSortBy)
  sortBy?: HotelSortBy;

  @ApiPropertyOptional({ enum: SortOrder })
  @IsOptional()
  @IsEnum(SortOrder)
  order?: SortOrder;

  @ApiPropertyOptional({ default: 1, description: '10 hotels per page' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

// ───────────── ITN-26: flights to the first city ─────────────

export class ItineraryFlightsQueryDto {
  @ApiProperty({
    example: 'LHR',
    description: 'Departure airport code (3 letters, IATA)',
  })
  @Transform(upperTrim)
  @Matches(/^[A-Z]{3}$/, {
    message: 'origin must be a 3-letter airport code like LHR',
  })
  origin: string;

  @ApiPropertyOptional({
    example: 'CAI',
    description:
      'Arrival airport code. If empty, the first city of the itinerary is used.',
  })
  @IsOptional()
  @Transform(upperTrim)
  @Matches(/^[A-Z]{3}$/, {
    message: 'destination must be a 3-letter airport code like CAI',
  })
  destination?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description:
      'Departure date, YYYY-MM-DD. Defaults to the itinerary start date.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'departureDate must be in YYYY-MM-DD format',
  })
  departureDate?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  adults?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9)
  children?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9)
  infants?: number;

  @ApiPropertyOptional({ enum: CabinClass })
  @IsOptional()
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
