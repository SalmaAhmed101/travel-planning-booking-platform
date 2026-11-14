import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export enum HotelSortBy {
  PRICE = 'price',
  RATING = 'rating',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class SearchHotelsDto {
  @ApiPropertyOptional({ description: 'City key (city_id), e.g. cairo. A city or a country is required.' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  city?: string;

  @ApiPropertyOptional({ description: 'Country code (country_code), e.g. EG. A city or a country is required.' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  country?: string;

  @ApiProperty({ example: '2026-12-28', description: 'Check-in date (first night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkIn must be a date in YYYY-MM-DD format' })
  checkIn: string;

  @ApiProperty({ example: '2027-01-03', description: 'Check-out date (not a night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkOut must be a date in YYYY-MM-DD format' })
  checkOut: string;

  @ApiProperty({ example: 2, description: 'Total number of guests' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  guests: number;

  @ApiPropertyOptional({ default: 1, description: 'Number of rooms wanted' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  rooms?: number = 1;

  @ApiPropertyOptional({ description: 'Minimum price per night (inclusive)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Maximum price per night (inclusive)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ description: 'Minimum average rating, 1 to 5 (unrated hotels are excluded)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ enum: HotelSortBy, description: 'Sort by price or rating (default: name)' })
  @IsOptional()
  @IsEnum(HotelSortBy)
  sortBy?: HotelSortBy;

  @ApiPropertyOptional({
    enum: SortOrder,
    description: 'Default: asc for price, desc for rating',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  order?: SortOrder;

  @ApiPropertyOptional({ default: 1, description: '10 hotels per page' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;
}