import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import {
  FlightSearchPageDto,
  SearchFlightsDto,
} from './dto/search-flights.dto';
import { FlightSearchService } from './flight-search.service';

@ApiTags('Flights')
@Controller('flights')
export class FlightSearchController {
  constructor(private readonly flightSearch: FlightSearchService) {}

  @Get('search')
  @Public()
  @ApiOperation({
    summary: 'Search one-way flights with available seats (FLT-11)',
    description:
      'Public search by IATA route and origin-local departure date. Returns upcoming scheduled flights of active airlines, earliest departure first. The cabin list includes only cabins with enough seats for the request.',
  })
  @ApiOkResponse({
    type: FlightSearchPageDto,
    description:
      'Page of matching flights and selectable cabins. No matches return an empty data array.',
  })
  @ApiBadRequestResponse({
    description:
      'Invalid date, passenger count, page, or airport code, or identical origin and destination.',
  })
  @ApiNotFoundResponse({
    description: 'An airport code is absent from the reference list.',
  })
  search(@Query() query: SearchFlightsDto): Promise<FlightSearchPageDto> {
    return this.flightSearch.search(query);
  }
}
