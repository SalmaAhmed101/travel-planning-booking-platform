import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { HotelHoldsService } from './hotel-holds.service';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';

@ApiTags('Hotel Bookings')
@Controller('hotel-bookings')
export class HotelBookingsController {
  constructor(private readonly holdsService: HotelHoldsService) {}

  @Post()
  @Roles(Role.USER)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Hold one or more rooms of a hotel for 10 minutes, all or nothing (registered user) - HTL-16, HTL-18',
  })
  @ApiCreatedResponse({
    description:
      'Rooms held; returns the hold id (bookingId), expiry, price per room and total price',
  })
  @ApiBadRequestResponse({
    description:
      'Invalid dates, no adult, too many guests for a room, duplicate room, or invalid ids',
  })
  @ApiNotFoundResponse({
    description: 'Hotel, or a room, not found or not active',
  })
  @ApiConflictResponse({
    description:
      'A room is blocked, outside its bookable ranges, or already held or booked: nothing is held',
  })
  create(
    @Body() dto: CreateHotelBookingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.holdsService.createHold(dto, user.id);
  }
}