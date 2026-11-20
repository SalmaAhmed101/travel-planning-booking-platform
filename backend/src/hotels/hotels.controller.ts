import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ModeratorOf } from '../common/decorators/moderator-of.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { HotelsService } from './hotels.service';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelsController {
  constructor(private readonly hotelsService: HotelsService) {}

  @Post()
  @Roles(Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Create a hotel profile (admin only) - HTL-01' })
  @ApiCreatedResponse({ description: 'Hotel created' })
  @ApiBadRequestResponse({ description: 'Validation failed or unknown city/country' })
  create(@Body() dto: CreateHotelDto) {
    return this.hotelsService.create(dto);
  }

  // NOTE: when you add GET /hotels/search (Phase 4), declare it ABOVE this
  // method, or "search" would be read as a hotel id.
  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Hotel details: profile, photos, amenities, rating - HTL-02' })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({ description: 'Hotel details' })
  @ApiBadRequestResponse({ description: 'Invalid hotel id' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  findOne(@Param('id', ParseObjectIdPipe) id: Types.ObjectId) {
    return this.hotelsService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.HOTEL_MODERATOR)
  @ModeratorOf('hotel')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Edit a hotel profile (assigned hotel moderator) - HTL-01' })
  @ApiParam({ name: 'id', type: String, description: 'Hotel id' })
  @ApiOkResponse({ description: 'Hotel updated' })
  @ApiBadRequestResponse({ description: 'Validation failed, invalid id, or unknown city/country' })
  @ApiNotFoundResponse({ description: 'Hotel not found' })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateHotelDto,
  ) {
    return this.hotelsService.update(id, dto);
  }
}