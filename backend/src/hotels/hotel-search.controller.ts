import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Public } from '../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { HotelSearchService } from './hotel-search.service';
import { SearchHotelsDto } from './dto/search-hotels.dto';
import { AvailableRoomsQueryDto } from './dto/available-rooms-query.dto';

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

  @Get(':id/rooms/available')
  @Public()
  @ApiOperation({
    summary:
      'Free rooms of a hotel for a stay, with type, beds, occupancy, price per night and total stay price - HTL-15',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({ description: 'Paginated free rooms, cheapest first' })
  @ApiBadRequestResponse({ description: 'Invalid or past dates, check-out not after check-in, or invalid id' })
  @ApiNotFoundResponse({ description: 'Hotel not found or not active' })
  availableRooms(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() dto: AvailableRoomsQueryDto,
  ) {
    return this.searchService.availableRooms(id, dto);
  }
}