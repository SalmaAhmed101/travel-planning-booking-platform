import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import {
  FlightSearchPageDto,
  RoundTripFlightSearchPageDto,
  SearchFlightsDto,
} from './dto/search-flights.dto';
import { FlightSearchService } from './flight-search.service';

@ApiTags('Flights')
@ApiExtraModels(FlightSearchPageDto, RoundTripFlightSearchPageDto)
@Controller('flights')
export class FlightSearchController {
  constructor(private readonly flightSearch: FlightSearchService) {}

  @Get('search')
  @Public()
  @ApiOperation({
    summary: 'Search one-way flights or round-trip pairs (FLT-11, FLT-12)',
    description:
      'Public search by IATA route. Supply passengers or typed counts with at least one adult. Add returnDate for same-airline round-trip pairs. Each date is local to its leg’s origin, and the return must depart strictly after outbound arrival in UTC. The same seat demand and optional cabin class apply to both legs.',
  })
  @ApiOkResponse({
    description:
      'Page of matching flights for one-way, or compatible outbound and return pairs when returnDate is supplied. No results return an empty data array.',
    schema: {
      anyOf: [
        { $ref: getSchemaPath(FlightSearchPageDto) },
        { $ref: getSchemaPath(RoundTripFlightSearchPageDto) },
      ],
    },
  })
  @ApiBadRequestResponse({
    description:
      'Invalid date, passenger count, page, or airport code, or identical origin and destination.',
  })
  @ApiNotFoundResponse({
    description: 'An airport code is absent from the reference list.',
  })
  search(
    @Query() query: SearchFlightsDto,
  ): Promise<FlightSearchPageDto | RoundTripFlightSearchPageDto> {
    return this.flightSearch.search(query);
  }
}
