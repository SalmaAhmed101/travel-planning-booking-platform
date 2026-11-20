import { Body, Controller, Param, Post } from '@nestjs/common';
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
import { ItineraryBookingsService } from './itinerary-bookings.service';
import { AttachBookingDto } from './dto/attach-booking.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Itinerary bookings (bonus)')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller('itineraries')
export class ItineraryBookingsController {
  constructor(
    private readonly itineraryBookingsService: ItineraryBookingsService,
  ) {}

  @Post(':id/bookings')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({
    summary:
      'Attach one of my confirmed bookings to a day of my itinerary (ITN-27, bonus)',
  })
  attach(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AttachBookingDto,
  ) {
    return this.itineraryBookingsService.attach(id, getUserId(user), dto);
  }
}
