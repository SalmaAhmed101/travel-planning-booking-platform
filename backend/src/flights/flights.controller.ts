import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { CreateFlightDto } from './dto/create-flight.dto';
import { FlightResponseDto } from './dto/flight-response.dto';
import { FlightsService } from './flights.service';

@ApiTags('Flights')
@ApiCookieAuth()
@Controller('flights')
export class FlightsController {
  constructor(private readonly flightsService: FlightsService) {}

  @Post()
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiOperation({
    summary: 'Create a scheduled flight (FLT-03)',
    description:
      'An active airline moderator creates a flight for their assigned airline. Supply each local date-time in its airport’s time zone. Skipped and repeated local times are rejected.',
  })
  @ApiCreatedResponse({
    type: FlightResponseDto,
    description: 'Created flight with UTC date-times.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid input, airport time zone, or flight schedule.',
  })
  @ApiUnauthorizedResponse({
    description: 'Login is required or the account is inactive.',
  })
  @ApiForbiddenResponse({
    description: 'An assigned airline moderator is required.',
  })
  @ApiNotFoundResponse({
    description: 'The assigned airline or a referenced airport was not found.',
  })
  @ApiConflictResponse({
    description:
      'The airline already uses this flight number on the departure-local date.',
  })
  create(
    @Body() dto: CreateFlightDto,
    @CurrentUser() user: AuthUser,
  ): Promise<FlightResponseDto> {
    return this.flightsService.create(dto, user);
  }
}
