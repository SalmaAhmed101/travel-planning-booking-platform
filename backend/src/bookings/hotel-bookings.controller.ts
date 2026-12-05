import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentUser } from '../common/decorators';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { BookingsService } from './bookings.service';
import { CancelBookingDto, UserBookingsQueryDto } from './dto/booking.dto';

@ApiTags('Hotel Bookings')
@Controller('hotel-bookings')
export class HotelBookingsLifecycleController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'List my hotel reservations (filter: upcoming, past, cancelled, all; paginated) - HTL-20',
  })
  @ApiOkResponse({ description: 'Paginated list of user hotel reservations' })
  listMine(
    @CurrentUser() user: AuthUser,
    @Query() query: UserBookingsQueryDto,
  ) {
    return this.bookingsService.listMyHotelBookings(user.id, query);
  }

  @Get(':id')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get a single hotel reservation (owner or admin) - HTL-20',
  })
  @ApiParam({ name: 'id', type: String, description: 'HotelBooking ObjectId' })
  @ApiOkResponse({ description: 'Hotel reservation details' })
  @ApiNotFoundResponse({ description: 'Hotel reservation not found' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getHotelBookingById(id, user);
  }

  @Get(':id/refund-preview')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Preview tier-based refund amount before cancelling a hotel reservation - HTL-21',
  })
  @ApiParam({ name: 'id', type: String, description: 'HotelBooking ObjectId' })
  @ApiOkResponse({ description: 'Refund preview calculation' })
  @ApiNotFoundResponse({ description: 'Hotel reservation not found' })
  refundPreview(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getHotelRefundPreview(id, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Cancel a hotel reservation, release room-nights, and issue tier-based Stripe refund - HTL-21',
  })
  @ApiParam({ name: 'id', type: String, description: 'HotelBooking ObjectId' })
  @ApiOkResponse({
    description: 'Reservation cancelled and refund processed if eligible',
  })
  @ApiNotFoundResponse({ description: 'Hotel reservation not found' })
  @ApiConflictResponse({ description: 'Reservation cannot be cancelled' })
  cancel(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingsService.cancelHotelBooking(id, user, dto.reason);
  }
}
