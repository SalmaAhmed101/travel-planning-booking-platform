import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { GetUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { ItineraryLookupsService } from './itinerary-lookups.service';
import {
  ItineraryFlightsQueryDto,
  ItineraryHotelsQueryDto,
} from './dto/itinerary-lookups.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Itinerary lookups')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller('itineraries')
export class ItineraryLookupsController {
  constructor(private readonly lookupsService: ItineraryLookupsService) {}

  @Get(':id/hotels')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({
    summary: 'Find hotels for one city group of my itinerary (ITN-25)',
  })
  hotels(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: ItineraryHotelsQueryDto,
  ) {
    return this.lookupsService.hotels(id, getUserId(user), query);
  }

  @Get(':id/flights')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({
    summary: 'Find flights to the first city of my itinerary (ITN-26)',
  })
  flights(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: ItineraryFlightsQueryDto,
  ) {
    return this.lookupsService.flights(id, getUserId(user), query);
  }
}
