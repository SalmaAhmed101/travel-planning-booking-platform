import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateBy,
} from 'class-validator';
import { CabinClass } from '../../common/enums';
import { isFlightSearchPrice } from '../flight-search-price.util';
import { FlightResponseDto } from './flight-response.dto';

const normalizeIata = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const parseCount = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export enum FlightSearchSortBy {
  PRICE = 'price',
  DURATION = 'duration',
  DEPARTURE_TIME = 'departureTime',
}

export enum FlightSearchSortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class SearchFlightsDto {
  @ApiProperty({ example: 'DXB', description: 'Departure airport IATA code.' })
  @Transform(normalizeIata)
  @Matches(/^[A-Z]{3}$/)
  origin: string;

  @ApiProperty({ example: 'LHR', description: 'Arrival airport IATA code.' })
  @Transform(normalizeIata)
  @Matches(/^[A-Z]{3}$/)
  destination: string;

  @ApiProperty({
    example: '2027-07-01',
    description:
      'Calendar date at the departure airport, in YYYY-MM-DD format.',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  departureDate: string;

  @ApiPropertyOptional({
    example: '2027-07-04',
    description:
      'Supply to search both legs. The return date is local to its departure airport, the original destination.',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  returnDate?: string;

  @ApiPropertyOptional({
    example: 2,
    minimum: 1,
    description:
      'Legacy seated-passenger count. Supply this or adult, child and infant counts.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  passengers?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: 1,
    description:
      'Travelers aged 12 or older. Required when using typed counts.',
  })
  @IsOptional()
  @Transform(parseCount)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  adults?: number;

  @ApiPropertyOptional({
    default: 0,
    minimum: 0,
    description: 'Travelers aged 2 to 11. Each child occupies a seat.',
  })
  @IsOptional()
  @Transform(parseCount)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  children?: number;

  @ApiPropertyOptional({
    default: 0,
    minimum: 0,
    description:
      'Travelers under 2. Infants occupy no seats and cannot outnumber adults.',
  })
  @IsOptional()
  @Transform(parseCount)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  infants?: number;

  @ApiPropertyOptional({
    enum: CabinClass,
    description:
      'If supplied, each leg must seat the whole party in this cabin class.',
  })
  @IsOptional()
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({
    example: 100,
    minimum: 0,
    description:
      'Inclusive minimum per seated passenger in platform currency. For a round trip, applies to both fares combined.',
  })
  @IsOptional()
  @Transform(parseCount)
  @ValidateBy({
    name: 'isFlightSearchPrice',
    validator: {
      validate: isFlightSearchPrice,
      defaultMessage: () =>
        'minPrice must be a nonnegative amount with up to two decimal places',
    },
  })
  minPrice?: number;

  @ApiPropertyOptional({
    example: 250,
    minimum: 0,
    description:
      'Inclusive maximum per seated passenger in platform currency. For a round trip, applies to both fares combined.',
  })
  @IsOptional()
  @Transform(parseCount)
  @ValidateBy({
    name: 'isFlightSearchPrice',
    validator: {
      validate: isFlightSearchPrice,
      defaultMessage: () =>
        'maxPrice must be a nonnegative amount with up to two decimal places',
    },
  })
  maxPrice?: number;

  @ApiPropertyOptional({
    enum: FlightSearchSortBy,
    default: FlightSearchSortBy.DEPARTURE_TIME,
    description:
      'Primary sort key. Departure sorting uses the outbound departure for round trips.',
  })
  @IsOptional()
  @IsEnum(FlightSearchSortBy)
  sortBy?: FlightSearchSortBy;

  @ApiPropertyOptional({
    enum: FlightSearchSortOrder,
    default: FlightSearchSortOrder.ASC,
    description: 'Direction for the primary sort key.',
  })
  @IsOptional()
  @IsEnum(FlightSearchSortOrder)
  order?: FlightSearchSortOrder;

  @ApiPropertyOptional({
    default: 1,
    minimum: 1,
    description: 'Page number. Results are returned 10 at a time.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

class FlightSearchAirportDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  id: string;

  @ApiProperty({ example: 'DXB' })
  iataCode: string;

  @ApiProperty({ example: 'Dubai International Airport' })
  name: string;

  @ApiProperty({ example: 'Asia/Dubai' })
  timeZone: string;
}

class FlightSearchAirlineDto {
  @ApiProperty({ example: 'Example Airlines' })
  name: string;

  @ApiProperty({ example: 'M3' })
  code: string;
}

export class FlightSearchCabinDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439015' })
  id: string;

  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @ApiProperty({ example: 2, description: 'Seats remaining in this cabin.' })
  availableSeats: number;

  @ApiProperty({
    example: 249.5,
    description: 'Fare per seat in the cabin currency.',
  })
  price: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}

class FlightSearchFareDto {
  @ApiProperty({
    example: 225.5,
    description: 'Fare per seated passenger in platform currency major units.',
  })
  amount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}

class FlightSearchOneWayFareDto extends FlightSearchFareDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439015' })
  cabinId: string;
}

class FlightSearchPairFareDto extends FlightSearchFareDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439015' })
  outboundCabinId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439016' })
  returnCabinId: string;
}

export class FlightSearchResultDto extends PickType(FlightResponseDto, [
  'id',
  'flightNumber',
  'airlineId',
  'departureTime',
  'arrivalTime',
  'departureLocalDate',
  'status',
] as const) {
  @ApiProperty({ type: FlightSearchAirlineDto })
  airline: FlightSearchAirlineDto;

  @ApiProperty({ type: FlightSearchAirportDto })
  departureAirport: FlightSearchAirportDto;

  @ApiProperty({ type: FlightSearchAirportDto })
  arrivalAirport: FlightSearchAirportDto;

  @ApiProperty({
    format: 'date-time',
    example: '2027-07-01T00:05:00+04:00',
  })
  departureLocalTime: string;

  @ApiProperty({
    format: 'date-time',
    example: '2027-07-01T00:15:00+01:00',
  })
  arrivalLocalTime: string;

  @ApiProperty({
    type: [FlightSearchCabinDto],
    description: 'Selectable cabins with enough seats.',
  })
  cabins: FlightSearchCabinDto[];

  @ApiPropertyOptional({
    type: FlightSearchOneWayFareDto,
    description:
      'The fare and cabin used for a price-filtered or price-sorted result.',
  })
  searchFare?: FlightSearchOneWayFareDto;

  @ApiPropertyOptional({
    example: 315,
    description: 'Elapsed flight time in minutes when sorting by duration.',
  })
  durationMinutes?: number;
}

export class FlightSearchPageDto {
  @ApiProperty({ type: [FlightSearchResultDto] })
  data: FlightSearchResultDto[];

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 1 })
  total: number;

  @ApiProperty({ example: 1 })
  totalPages: number;
}

class FlightSearchPairDto {
  @ApiProperty({ type: FlightSearchResultDto })
  outbound: FlightSearchResultDto;

  @ApiProperty({ type: FlightSearchResultDto })
  return: FlightSearchResultDto;

  @ApiPropertyOptional({
    type: FlightSearchPairFareDto,
    description:
      'The combined fare and cabin IDs used for a price-filtered or price-sorted pair.',
  })
  searchFare?: FlightSearchPairFareDto;

  @ApiPropertyOptional({
    example: 615,
    description:
      'Combined flight time in minutes, excluding the stay, when sorting by duration.',
  })
  durationMinutes?: number;
}

export class RoundTripFlightSearchPageDto extends OmitType(
  FlightSearchPageDto,
  ['data'] as const,
) {
  @ApiProperty({ type: [FlightSearchPairDto] })
  data: FlightSearchPairDto[];
}
