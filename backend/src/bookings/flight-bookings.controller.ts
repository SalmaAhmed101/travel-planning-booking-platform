import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentUser } from '../common/decorators';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { BookingsService } from './bookings.service';
import { CancelBookingDto, UserBookingsQueryDto } from './dto/booking.dto';

@ApiTags('Flight Bookings')
@Controller('flight-bookings')
export class FlightBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'List my flight bookings (filter: upcoming, past, cancelled, all; paginated) - FLT-25',
  })
  @ApiOkResponse({ description: 'Paginated list of user flight bookings' })
  listMine(
    @CurrentUser() user: AuthUser,
    @Query() query: UserBookingsQueryDto,
  ) {
    return this.bookingsService.listMyFlightBookings(user.id, query);
  }

  @Get(':id')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get a single flight booking (owner or admin) - FLT-25',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({ description: 'Flight booking details' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getFlightBookingById(id, user);
  }

  @Get(':id/refund-preview')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Preview tier-based refund amount before cancelling a flight booking - FLT-26',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({ description: 'Refund preview calculation' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  refundPreview(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getFlightRefundPreview(id, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Cancel a flight booking, release seats, and issue tier-based Stripe refund - FLT-26',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({
    description: 'Booking cancelled and refund processed if eligible',
  })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiConflictResponse({ description: 'Booking cannot be cancelled' })
  cancel(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingsService.cancelFlightBooking(id, user, dto.reason);
  }

  @Get(':id/e-ticket')
  @ApiCookieAuth()
  @ApiProduces('application/pdf')
  @ApiOperation({
    summary:
      'Download e-ticket PDF for a confirmed or completed flight booking - FLT-23',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({ description: 'PDF e-ticket file stream' })
  @ApiNotFoundResponse({ description: 'Flight booking not found' })
  @ApiConflictResponse({ description: 'Booking is not confirmed/completed' })
  async downloadETicket(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.bookingsService.generateETicket(
      id,
      user,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length.toString(),
    });
    res.send(buffer);
  }
}
