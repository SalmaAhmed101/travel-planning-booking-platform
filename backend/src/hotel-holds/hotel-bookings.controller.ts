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
import { HotelHoldsService } from './hotel-holds.service';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';

@ApiTags('Hotel bookings')
@Controller('hotel-bookings')
export class HotelBookingsController {
  constructor(private readonly holdsService: HotelHoldsService) {}

  // TODO(auth): registered users only, and store the user id, once guards exist.
  // TODO(M5): create the Pending Payment HotelBooking document with _id = bookingId
  // once M5's schema is in develop.
  @Post()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Hold one or more rooms of a hotel for 10 minutes, all or nothing (registered user) - HTL-16, HTL-18',
  })
  @ApiCreatedResponse({
    description: 'Rooms held; returns the hold id (bookingId), expiry, price per room and total price',
  })
  @ApiBadRequestResponse({
    description:
      'Invalid dates, no adult, too many guests for a room, duplicate room, or invalid ids',
  })
  @ApiNotFoundResponse({ description: 'Hotel, or a room, not found or not active' })
  @ApiConflictResponse({
    description: 'A room is blocked, outside its bookable ranges, or already held or booked: nothing is held',
  })
  create(@Body() dto: CreateHotelBookingDto) {
    return this.holdsService.createHold(dto);
  }
}