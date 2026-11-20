import { Body, Controller, Headers, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { SubmitFlightPassengerDetailsDto } from '../flights/dto/flight-passenger-details.dto';
import { FlightHoldResponseDto } from './flight-hold.dto';
import { FlightHoldsService } from './flight-holds.service';

@ApiTags('Flight Bookings')
@ApiCookieAuth()
@Controller('flight-bookings')
export class FlightHoldsController {
  constructor(private readonly holds: FlightHoldsService) {}

  @Post('hold')
  @Roles(Role.USER)
  @ApiOperation({
    summary: 'Hold flight seats for 10 minutes (FLT-22)',
    description:
      'Revalidates and prices the submission, reserves all selected legs, and creates one Pending Payment booking. A retry with the same idempotency key and submission returns the original active booking and price.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      'A UUID v4 for this booking attempt. Send the same key when retrying it.',
    schema: {
      type: 'string',
      format: 'uuid',
      example: '11bc8bd3-c157-4c0b-ae46-70018f417d18',
    },
  })
  @ApiCreatedResponse({ type: FlightHoldResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid booking submission or idempotency key.',
  })
  @ApiUnauthorizedResponse({ description: 'Login required.' })
  @ApiForbiddenResponse({
    description: 'A registered traveler account is required.',
  })
  @ApiNotFoundResponse({
    description: 'The selected flight, cabin, or airline is unavailable.',
  })
  @ApiConflictResponse({
    description:
      'The selection is no longer available, or this idempotency key is tied to a different or closed attempt.',
  })
  hold(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') key: string | undefined,
    @Body() dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightHoldResponseDto> {
    return this.holds.reserve(user.id, key, dto);
  }
}
