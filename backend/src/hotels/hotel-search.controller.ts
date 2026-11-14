import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { HotelSearchService } from './hotel-search.service';
import { SearchHotelsDto } from './dto/search-hotels.dto';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelSearchController {
  constructor(private readonly searchService: HotelSearchService) {}

  @Get('search')
  @Public()
  @ApiOperation({
    summary:
      'Search hotels with free rooms for the stay: city or country, dates, guests, rooms, price, rating, sorting - HTL-11, HTL-12',
  })
  @ApiOkResponse({
    description:
      'Paginated hotels (10 per page) with their cheapest free room price per night and for the whole stay',
  })
  @ApiBadRequestResponse({
    description: 'No city or country, invalid or past dates, check-out not after check-in, or invalid filters',
  })
  search(@Query() dto: SearchHotelsDto) {
    return this.searchService.search(dto);
  }
}