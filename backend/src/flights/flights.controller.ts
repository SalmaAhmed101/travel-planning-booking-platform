import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { FlightStatus, Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CancelFlightDto } from './dto/cancel-flight.dto';
import { CreateFlightDto } from './dto/create-flight.dto';
import { FlightResponseDto } from './dto/flight-response.dto';
import { UpdateFlightDto } from './dto/update-flight.dto';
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

  @Patch(':id')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiOperation({
    summary: 'Edit a scheduled flight (FLT-05)',
    description:
      'Edit airport-local times before the flight reaches its UTC departure time (FLT-30). An airport change requires its new local time and a flight with no bookings or active holds. Confirmed booking customers are notified when a UTC time changes. Use the cabin PATCH route to edit fare or capacity.',
  })
  @ApiOkResponse({
    type: FlightResponseDto,
    description: 'Flight with the saved UTC date-times.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid ID, body, airport time zone, or resulting schedule.',
  })
  @ApiUnauthorizedResponse({
    description: 'Login is required or the account is inactive.',
  })
  @ApiForbiddenResponse({
    description: 'An airline moderator account is required.',
  })
  @ApiNotFoundResponse({
    description:
      'Flight outside the moderator assignment, flight missing, or airport missing.',
  })
  @ApiConflictResponse({
    description:
      'The flight is no longer editable, its schedule changed concurrently, a booking or active hold restricts the airport change, or the flight number conflicts on the departure-local date.',
  })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateFlightDto,
    @CurrentUser() user: AuthUser,
  ): Promise<FlightResponseDto> {
    return this.flightsService.update(id, dto, user);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiOperation({
    summary: 'Cancel a scheduled flight (FLT-06)',
    description:
      'An assigned airline moderator confirms cancellation before the flight reaches its UTC departure time (FLT-30). The flight.cancelled event is dispatched after saving. A repeat or a departed flight returns 409.',
  })
  @ApiOkResponse({
    description: 'Saved flight with status CANCELLED.',
    schema: {
      allOf: [
        { $ref: getSchemaPath(FlightResponseDto) },
        {
          properties: {
            status: {
              type: 'string',
              enum: [FlightStatus.CANCELLED],
              example: FlightStatus.CANCELLED,
            },
          },
        },
      ],
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid ID, missing confirmation, or invalid request body.',
  })
  @ApiUnauthorizedResponse({
    description: 'Login is required or the account is inactive.',
  })
  @ApiForbiddenResponse({
    description: 'An airline moderator account is required.',
  })
  @ApiNotFoundResponse({
    description: 'Flight not found within the moderator assignment.',
  })
  @ApiConflictResponse({
    description:
      'The flight has already been cancelled, has departed, or is no longer scheduled.',
  })
  cancel(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CancelFlightDto,
    @CurrentUser() user: AuthUser,
  ): Promise<FlightResponseDto> {
    return this.flightsService.cancel(id, dto.reason, user);
  }
}
