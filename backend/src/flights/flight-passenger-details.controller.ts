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
  FlightPassengerDetailsResponseDto,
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
    summary: 'Validate passenger details and extra baggage (FLT-19)',
    description:
      'Validates passenger details, flight and cabin selections, and extra baggage before the seat-hold step. Use fictional traveler data when testing this route.',
  })
  @ApiOkResponse({
    type: FlightPassengerDetailsResponseDto,
    description:
      'Validated selections, passenger counts, and the extra-baggage fee.',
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
      'Current seat availability, cabin currency, or the baggage policy prevents submission.',
  })
  submit(
    @Body() dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightPassengerDetailsResponseDto> {
    return this.passengerDetails.submit(dto);
  }
}
