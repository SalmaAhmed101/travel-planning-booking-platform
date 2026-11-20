import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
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
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import {
  CreateFlightCabinDto,
  FlightCabinResponseDto,
  UpdateFlightCabinDto,
} from './dto/flight-cabin.dto';
import { FlightCabinsService } from './flight-cabins.service';

@ApiTags('Flights')
@ApiCookieAuth()
@ApiParam({ name: 'id', description: 'Flight ObjectId' })
@ApiBadRequestResponse({ description: 'Invalid ID or cabin fields.' })
@ApiUnauthorizedResponse({
  description: 'Login is required or the account is inactive.',
})
@ApiForbiddenResponse({
  description: 'An airline moderator account is required.',
})
@ApiNotFoundResponse({
  description: 'Flight or cabin not found within the moderator’s assignment.',
})
@Roles(Role.AIRLINE_MODERATOR)
@Controller('flights/:id/cabins')
export class FlightCabinsController {
  constructor(private readonly cabins: FlightCabinsService) {}

  @Post()
  @ApiOperation({
    summary: 'Add a cabin category (FLT-04)',
    description:
      'An assigned airline moderator can add one cabin per class on a scheduled flight.',
  })
  @ApiCreatedResponse({
    type: FlightCabinResponseDto,
    description: 'Cabin created.',
  })
  @ApiConflictResponse({
    description:
      'The cabin class already exists or the flight is not scheduled.',
  })
  create(
    @Param('id', ParseObjectIdPipe) flightId: Types.ObjectId,
    @Body() dto: CreateFlightCabinDto,
    @CurrentUser() user: AuthUser,
  ): Promise<FlightCabinResponseDto> {
    return this.cabins.create(flightId, dto, user);
  }

  @Patch(':cabinId')
  @ApiParam({
    name: 'cabinId',
    description: 'Cabin ObjectId returned when the cabin was created',
  })
  @ApiOperation({
    summary: 'Update a cabin category (FLT-04)',
    description:
      'An assigned airline moderator can update fare, capacity and baggage allowance on a scheduled flight. The cabin class is fixed.',
  })
  @ApiOkResponse({
    type: FlightCabinResponseDto,
    description: 'Updated cabin.',
  })
  @ApiConflictResponse({
    description:
      'The seat count would be below booked plus held seats, exclude an assigned seat number, or the flight is not scheduled.',
  })
  update(
    @Param('id', ParseObjectIdPipe) flightId: Types.ObjectId,
    @Param('cabinId', ParseObjectIdPipe) cabinId: Types.ObjectId,
    @Body() dto: UpdateFlightCabinDto,
    @CurrentUser() user: AuthUser,
  ): Promise<FlightCabinResponseDto> {
    return this.cabins.update(flightId, cabinId, dto, user);
  }
}
