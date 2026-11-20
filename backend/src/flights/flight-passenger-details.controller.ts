import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import {
  FlightBookingSummaryDto,
  SubmitFlightPassengerDetailsDto,
} from './dto/flight-passenger-details.dto';
import { FlightPassengerDetailsService } from './flight-passenger-details.service';

@ApiTags('Flight Bookings')
@ApiCookieAuth()
@Controller('flight-bookings')
export class FlightPassengerDetailsController {
  constructor(
    private readonly passengerDetails: FlightPassengerDetailsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Roles(Role.USER)
  @ApiOperation({
    summary: 'Review the flight booking summary (FLT-19, FLT-21)',
    description:
      'Validates the passenger and baggage submission and previews the full party price before the seat-hold step. Adults and children pay the selected cabin fare for each leg. Infants pay 10% per leg, rounded to cents. The booking price is saved during the hold step. Use fictional traveler data when testing this route.',
  })
  @ApiOkResponse({
    type: FlightBookingSummaryDto,
    description:
      'Itinerary, selected cabins, passenger counts, baggage breakdown, and the total price preview.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid passenger details, itinerary, or baggage selection.',
  })
  @ApiUnauthorizedResponse({ description: 'Login required.' })
  @ApiForbiddenResponse({
    description: 'A registered traveler account is required.',
  })
  @ApiNotFoundResponse({
    description: 'The selected flight or cabin is unavailable.',
  })
  @ApiConflictResponse({
    description:
      'Current seats, cabin fares, or the baggage policy prevent the booking preview.',
  })
  submit(
    @Body() dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightBookingSummaryDto> {
    return this.passengerDetails.submit(dto);
  }
}
