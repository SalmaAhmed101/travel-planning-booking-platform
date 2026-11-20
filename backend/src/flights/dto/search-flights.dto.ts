import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { CabinClass } from '../../common/enums';
import { FlightResponseDto } from './flight-response.dto';

const normalizeIata = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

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

  @ApiProperty({
    example: 2,
    minimum: 1,
    description: 'Number of seats required together in one cabin category.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  passengers: number;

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

class FlightSearchCabinDto {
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
