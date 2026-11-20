import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { AcceptPoliciesDto } from './dto/booking.dto';

@ApiTags('Booking Policies')
@Controller('bookings')
export class BookingPoliciesController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get(':type/:id/policies')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Get applicable provider policies and acceptance status for a booking - PAY-02',
  })
  @ApiParam({
    name: 'type',
    enum: ['flight', 'hotel'],
    description: 'Booking type (flight or hotel)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Booking ObjectId' })
  @ApiOkResponse({ description: 'Applicable provider policies' })
  @ApiBadRequestResponse({ description: 'Invalid type or booking id' })
  @ApiNotFoundResponse({ description: 'Booking not found' })
  getPolicies(
    @Param('type') type: string,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.getBookingPolicies(type, id, user);
  }

  @Post(':type/:id/accept-policies')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Record timestamped acceptance of provider policies before payment - PAY-02',
  })
  @ApiParam({
    name: 'type',
    enum: ['flight', 'hotel'],
    description: 'Booking type (flight or hotel)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Booking ObjectId' })
  @ApiOkResponse({ description: 'Policy acceptance recorded with timestamp' })
  @ApiBadRequestResponse({
    description: 'Must send { "accepted": true } with valid type and id',
  })
  @ApiConflictResponse({
    description: 'Booking is not pending payment or hold expired',
  })
  @ApiNotFoundResponse({ description: 'Booking not found' })
  acceptPolicies(
    @Param('type') type: string,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() _dto: AcceptPoliciesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.bookingsService.acceptBookingPolicies(type, id, user);
  }
}
