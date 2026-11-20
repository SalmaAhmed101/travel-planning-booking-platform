import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Public } from '../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { FlightDetailsDto } from './dto/flight-details.dto';
import {
  FlightSearchPageDto,
  RoundTripFlightSearchPageDto,
  SearchFlightsDto,
} from './dto/search-flights.dto';
import { FlightDetailsService } from './flight-details.service';
import { FlightSearchService } from './flight-search.service';

@ApiTags('Flights')
@ApiExtraModels(FlightSearchPageDto, RoundTripFlightSearchPageDto)
@Controller('flights')
export class FlightSearchController {
  constructor(
    private readonly flightSearch: FlightSearchService,
    private readonly flightDetails: FlightDetailsService,
  ) {}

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

  // Register the literal search path before this dynamic ID path.
  @Get(':id')
  @Public()
  @ApiOperation({
    summary: 'View flight details (FLT-17)',
    description:
      'Public details for an upcoming scheduled flight from an active airline. Sold-out cabins remain visible with zero available seats. At the UTC departure time the flight becomes unavailable and returns 404 (FLT-30).',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Flight ID returned by flight search.',
  })
  @ApiOkResponse({
    type: FlightDetailsDto,
    description: 'Flight schedule, cabins, and airline policies.',
  })
  @ApiBadRequestResponse({ description: 'Invalid flight ID.' })
  @ApiNotFoundResponse({
    description: 'Flight is missing or unavailable for public viewing.',
  })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ): Promise<FlightDetailsDto> {
    return this.flightDetails.findOne(id);
  }
}
