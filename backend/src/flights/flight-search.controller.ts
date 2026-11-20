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
    summary:
      'Search, filter, and sort flights or round-trip pairs (FLT-11, FLT-12, FLT-15)',
    description:
      'Public search by IATA route. Supply passengers or typed counts with at least one adult. Add returnDate for same-airline pairs with a return departure after outbound arrival in UTC. Price bounds are inclusive and use the lowest fare in range for one seated passenger in platform currency. Round-trip price adds the two cabin fares. Duration uses UTC elapsed flight time and sums both legs for a pair, excluding the stay. Departure sorting uses the outbound UTC time.',
  })
  @ApiOkResponse({
    description:
      'Page of flights or compatible pairs. Price requests include searchFare with the matching cabin IDs. Duration sorting includes durationMinutes. No matches return an empty data array.',
    schema: {
      anyOf: [
        { $ref: getSchemaPath(FlightSearchPageDto) },
        { $ref: getSchemaPath(RoundTripFlightSearchPageDto) },
      ],
    },
  })
  @ApiBadRequestResponse({
    description:
      'Invalid date, passenger count, airport, page, sort option, or price range. Origin and destination must differ.',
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
