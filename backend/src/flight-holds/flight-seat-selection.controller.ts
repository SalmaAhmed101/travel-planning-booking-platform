import { Body, Controller, Param, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import {
  FlightSeatSelectionDto,
  SelectFlightSeatDto,
} from './flight-seat-selection.dto';
import { FlightSeatSelectionService } from './flight-seat-selection.service';

@ApiTags('Flight Bookings')
@ApiCookieAuth()
@Controller('flight-bookings')
export class FlightSeatSelectionController {
  constructor(private readonly seats: FlightSeatSelectionService) {}

  @Patch(':id/seat')
  @Roles(Role.USER)
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Booking ID returned by the seat-hold endpoint.',
  })
  @ApiOperation({
    summary: 'Select or change a passenger’s flight seat (FLT-28)',
    description:
      'The booking owner can select a cabin-scoped seat for a seated passenger during an active hold or after confirmation, before the selected leg departs. Changing seats preserves the current assignment if the new selection fails.',
  })
  @ApiOkResponse({ type: FlightSeatSelectionDto })
  @ApiBadRequestResponse({
    description: 'Invalid booking ID, passenger, leg, or seat number.',
  })
  @ApiUnauthorizedResponse({ description: 'Login required.' })
  @ApiForbiddenResponse({
    description: 'A registered traveler account is required.',
  })
  @ApiNotFoundResponse({
    description: 'Booking not found for the signed-in traveler.',
  })
  @ApiConflictResponse({
    description: 'Booking, hold, flight, or seat is no longer eligible.',
  })
  select(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Body() dto: SelectFlightSeatDto,
  ): Promise<FlightSeatSelectionDto> {
    return this.seats.select(id, user.id, dto);
  }
}
