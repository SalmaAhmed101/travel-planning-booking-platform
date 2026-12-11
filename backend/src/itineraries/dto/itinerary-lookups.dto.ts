import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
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

// Same values as Member 3's FlightSearchSortBy / FlightSearchSortOrder
export const FLIGHT_SORT_BY = ['price', 'duration', 'departureTime'] as const;
export const FLIGHT_SORT_ORDER = ['asc', 'desc'] as const;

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

  @ApiPropertyOptional({
    example: '2027-12-20',
    description: 'Optional check-in override (YYYY-MM-DD). Defaults to the city group start date.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'checkIn must be in YYYY-MM-DD format',
  })
  checkIn?: string;

  @ApiPropertyOptional({
    example: '2027-12-22',
    description: 'Optional check-out override (YYYY-MM-DD). Defaults to the day after the city group ends.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'checkOut must be in YYYY-MM-DD format',
  })
  checkOut?: string;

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

// ───────────── ITN-26: flights to the first city (reuses FLT-11/12/15) ─────────────

export class ItineraryFlightsQueryDto {
  @ApiProperty({
    example: 'DXB',
    description: 'Departure airport code (3 letters, IATA)',
  })
  @Transform(upperTrim)
  @Matches(/^[A-Z]{3}$/, {
    message: 'origin must be a 3-letter airport code like DXB',
  })
  origin: string;

  @ApiPropertyOptional({
    example: 'CAI',
    description:
      'Arrival airport code. If empty, an airport of the FIRST CITY of the itinerary is used.',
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
      'Outbound date, YYYY-MM-DD. Defaults to the itinerary start date.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'departureDate must be in YYYY-MM-DD format',
  })
  departureDate?: string;

  @ApiPropertyOptional({
    example: '2026-12-08',
    description:
      'Add this to search a round trip (the return flies back to the origin).',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'returnDate must be in YYYY-MM-DD format',
  })
  returnDate?: string;

  @ApiPropertyOptional({
    default: 1,
    description: 'Travelers aged 12 or older (at least 1)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  adults?: number;

  @ApiPropertyOptional({ default: 0, description: 'Travelers aged 2 to 11' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9)
  children?: number;

  @ApiPropertyOptional({
    default: 0,
    description: 'Travelers under 2 (cannot outnumber adults)',
  })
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

  @ApiPropertyOptional({
    example: 100,
    description: 'Minimum price per seated passenger',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({
    example: 250,
    description: 'Maximum price per seated passenger',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ enum: FLIGHT_SORT_BY, default: 'departureTime' })
  @IsOptional()
  @IsIn(FLIGHT_SORT_BY as unknown as string[])
  sortBy?: (typeof FLIGHT_SORT_BY)[number];

  @ApiPropertyOptional({ enum: FLIGHT_SORT_ORDER, default: 'asc' })
  @IsOptional()
  @IsIn(FLIGHT_SORT_ORDER as unknown as string[])
  order?: (typeof FLIGHT_SORT_ORDER)[number];

  @ApiPropertyOptional({ default: 1, description: '10 results per page' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
