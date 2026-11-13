import { Body, Controller, Param, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';

@ApiTags('Rooms')
@Controller('hotels')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post(':id/rooms')
  @Roles(Role.HOTEL_MODERATOR)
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
}