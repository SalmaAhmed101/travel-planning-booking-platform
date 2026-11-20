import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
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
  FlightBookingsQueryDto,
  FlightBookingsResponseDto,
} from './dto/flight-bookings.dto';
import {
  FlightBookingListService,
  PASSENGER_CSV_COLUMNS,
} from './flight-booking-list.service';

@ApiTags('Flights')
@ApiCookieAuth()
@ApiParam({ name: 'id', type: String, description: 'Flight ObjectId' })
@ApiBadRequestResponse({
  description: 'Invalid flight ID or pagination input.',
})
@ApiUnauthorizedResponse({
  description: 'Login is required or the account is inactive.',
})
@ApiForbiddenResponse({
  description: 'An airline moderator account is required.',
})
@ApiNotFoundResponse({
  description: 'Flight does not exist within the moderator assignment.',
})
@Roles(Role.AIRLINE_MODERATOR)
@Controller('flights/:id')
export class FlightBookingListController {
  constructor(private readonly bookings: FlightBookingListService) {}

  @Get('bookings')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'List a flight’s bookings and remaining seats (FLT-29)',
    description:
      'Lists Confirmed and Cancelled bookings where the flight is either leg. Pages contain up to 10 rows, newest first. Includes remaining seats by cabin.',
  })
  @ApiOkResponse({ type: FlightBookingsResponseDto })
  list(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Query() query: FlightBookingsQueryDto,
  ): Promise<FlightBookingsResponseDto> {
    return this.bookings.list(id, user, query.page);
  }

  @Get('passengers/export')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Download a flight’s passenger CSV (FLT-29)',
    description:
      'Exports all Confirmed and Cancelled passengers on either leg. Returns just the header when none are found.',
  })
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'UTF-8 CSV with columns ' + PASSENGER_CSV_COLUMNS.join(', '),
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
    headers: {
      'Content-Disposition': {
        schema: {
          type: 'string',
          example:
            'attachment; filename="flight-507f1f77bcf86cd799439011-passengers.csv"',
        },
      },
    },
  })
  async exportPassengers(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    const csv = await this.bookings.exportPassengers(id, user);
    return new StreamableFile(csv, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="flight-${id.toHexString()}-passengers.csv"`,
    });
  }
}
