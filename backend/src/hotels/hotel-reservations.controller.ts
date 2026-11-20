import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { ModeratorOf } from '../common/decorators/moderator-of.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { HotelReservationsService } from './hotel-reservations.service';
import { HotelReservationsQueryDto } from './dto/hotel-reservations-query.dto';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelReservationsController {
  constructor(private readonly reservationsService: HotelReservationsService) {}

  @Get(':id/reservations')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Reservations of the moderator's hotel: guest, rooms, dates, status; filter by status and dates (assigned hotel moderator) - HTL-22",
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({ description: 'Paginated reservations, ordered by check-in' })
  @ApiBadRequestResponse({ description: 'Invalid id, status or dates' })
  @ApiForbiddenResponse({ description: 'Not a hotel moderator' })
  @ApiNotFoundResponse({
    description: 'Hotel not found, or not the moderator of this hotel',
  })
  list(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: HotelReservationsQueryDto,
  ) {
    return this.reservationsService.list(id, query);
  }
}
