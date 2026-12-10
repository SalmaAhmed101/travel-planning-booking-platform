import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { ModeratorOf } from '../common/decorators/moderator-of.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { AddAvailabilityDto } from './dto/add-availability.dto';
import { UpdateAvailabilityDto } from './dto/update-availability.dto';
import { SetRoomStatusDto } from './dto/set-room-status.dto';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { ListRoomsQueryDto } from './dto/list-rooms-query.dto';

@ApiTags('Rooms')
@Controller('hotels')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post(':id/rooms')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Add a room to a hotel (assigned hotel moderator) - HTL-03' })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiCreatedResponse({ description: 'Room created' })
  @ApiBadRequestResponse({ description: 'Validation failed or invalid hotel id' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  @ApiConflictResponse({ description: 'Room number already exists in this hotel' })
  create(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CreateRoomDto,
  ) {
    return this.roomsService.create(id, dto);
  }

  @Get(':id/rooms')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary: "List all rooms of a hotel, including inactive ones (assigned hotel moderator) - HTL-03",
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({ description: 'Paginated rooms sorted by room number' })
  @ApiBadRequestResponse({ description: 'Invalid id or query' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  list(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: ListRoomsQueryDto,
  ) {
    return this.roomsService.list(id, query);
  }

  @Patch(':id/rooms/:roomId')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({ summary: "Edit a room's beds, occupancy and price (assigned hotel moderator) - HTL-05" })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'roomId', type: String, description: 'Room id' })
  @ApiOkResponse({ description: 'Room updated' })
  @ApiBadRequestResponse({ description: 'Validation failed or invalid id' })
  @ApiNotFoundResponse({ description: 'Room not found in this hotel' })
  @ApiConflictResponse({ description: 'Cannot lower max occupancy while the room has reservations' })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('roomId', ParseObjectIdPipe) roomId: Types.ObjectId,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.roomsService.update(id, roomId, dto);
  }

  @Post(':id/rooms/:roomId/availability')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Add a bookable date range to a room (assigned hotel moderator) - HTL-04' })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'roomId', type: String, description: 'Room id' })
  @ApiCreatedResponse({ description: 'Range added; returns the room with its bookable ranges' })
  @ApiBadRequestResponse({ description: 'Invalid dates, range in the past, or invalid id' })
  @ApiNotFoundResponse({ description: 'Room not found in this hotel' })
  @ApiConflictResponse({ description: 'Range overlaps an existing bookable range' })
  addAvailability(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('roomId', ParseObjectIdPipe) roomId: Types.ObjectId,
    @Body() dto: AddAvailabilityDto,
  ) {
    return this.roomsService.addAvailability(id, roomId, dto);
  }

  @Patch(':id/rooms/:roomId/availability')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Block dates, unblock dates, or remove a bookable range (assigned hotel moderator) - HTL-05, HTL-06',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'roomId', type: String, description: 'Room id' })
  @ApiOkResponse({ description: 'Availability updated; returns the room' })
  @ApiBadRequestResponse({ description: 'Validation failed, invalid dates or invalid id' })
  @ApiNotFoundResponse({ description: 'Room, blocked range or bookable range not found' })
  @ApiConflictResponse({
    description: 'Overlaps another blocked range, or a Confirmed / Pending Payment reservation',
  })
  updateAvailability(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('roomId', ParseObjectIdPipe) roomId: Types.ObjectId,
    @Body() dto: UpdateAvailabilityDto,
  ) {
    return this.roomsService.updateAvailability(id, roomId, dto);
  }

  @Patch(':id/rooms/:roomId/status')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Deactivate or reactivate a room (assigned hotel moderator) - HTL-06',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'roomId', type: String, description: 'Room id' })
  @ApiOkResponse({ description: 'Room status updated; returns the room' })
  @ApiBadRequestResponse({ description: 'Validation failed or invalid id' })
  @ApiNotFoundResponse({ description: 'Room not found in this hotel' })
  setStatus(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('roomId', ParseObjectIdPipe) roomId: Types.ObjectId,
    @Body() dto: SetRoomStatusDto,
  ) {
    return this.roomsService.setStatus(id, roomId, dto);
  }

  @Delete(':id/rooms/:roomId')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Delete a room that was never reserved (assigned hotel moderator) - HTL-06',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiParam({ name: 'roomId', type: String, description: 'Room id' })
  @ApiOkResponse({ description: 'Room deleted' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Room not found in this hotel' })
  @ApiConflictResponse({
    description: 'The room has reservations; deactivate it instead',
  })
  remove(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('roomId', ParseObjectIdPipe) roomId: Types.ObjectId,
  ) {
    return this.roomsService.remove(id, roomId);
  }

  @Get(':id/availability')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Per-room availability for a date range: Available / Booked (with reference) / Blocked (assigned hotel moderator) - HTL-08',
  })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({
    description:
      'Paginated rooms, each with segments { from, to, status: AVAILABLE | BOOKED | BLOCKED | NOT_OFFERED }',
  })
  @ApiBadRequestResponse({ description: 'Invalid dates, range longer than 366 nights, or invalid id' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  getAvailability(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: AvailabilityQueryDto,
  ) {
    return this.roomsService.getAvailability(id, query);
  }
}