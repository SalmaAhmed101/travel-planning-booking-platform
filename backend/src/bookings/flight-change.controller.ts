import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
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
import { FlightChangeService } from './flight-change.service';
import {
  ChangeFlightDto,
  ChangeFlightPreviewQueryDto,
} from './dto/change-flight.dto';

@ApiTags('Flight Bookings')
@Controller('flight-bookings')
export class FlightChangeController {
  constructor(private readonly flightChangeService: FlightChangeService) {}

  @Get(':id/change-flight/preview')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Preview fare difference before changing a confirmed flight booking - FLT-27 (Bonus)',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({ description: 'Fare difference preview' })
  @ApiBadRequestResponse({ description: 'Route mismatch or invalid flight id' })
  @ApiConflictResponse({ description: 'Booking not confirmed or no seats' })
  @ApiNotFoundResponse({ description: 'Booking or flight not found' })
  previewChange(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: ChangeFlightPreviewQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightChangeService.previewChangeFlight(
      id,
      query.newFlightId,
      user,
    );
  }

  @Patch(':id/change-flight')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Change a confirmed flight booking to another flight/date on the same route and cabin - FLT-27 (Bonus)',
  })
  @ApiParam({ name: 'id', type: String, description: 'FlightBooking ObjectId' })
  @ApiOkResponse({
    description:
      'Returns PAYMENT_REQUIRED with Stripe clientSecret if fare is higher, or CHANGED with updated booking (and refund if lower)',
  })
  @ApiBadRequestResponse({
    description: 'Route mismatch or unverified payment',
  })
  @ApiConflictResponse({ description: 'Booking not confirmed or no seats' })
  @ApiNotFoundResponse({ description: 'Booking or flight not found' })
  changeFlight(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ChangeFlightDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightChangeService.changeFlight(id, dto, user);
  }
}
