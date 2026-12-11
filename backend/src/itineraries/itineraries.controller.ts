import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { GetUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { ItinerariesService } from './itineraries.service';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { AddDayDto, ReorderDaysDto, UpdateDayDto } from './dto/day.dto';
import { ListItinerariesQueryDto } from './dto/list-itineraries-query.dto';
import { getUserId } from './utils/current-user.util';

// Swagger would guess "object" from the Types.ObjectId annotation, so every id
// parameter is declared as a plain string here.
const IdParam = ApiParam({
  name: 'id',
  type: String,
  description: 'Itinerary id',
});
const DayIdParam = ApiParam({
  name: 'dayId',
  type: String,
  description: 'Day id',
});

@ApiTags('Itineraries')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller('itineraries')
export class ItinerariesController {
  constructor(private readonly itinerariesService: ItinerariesService) {}

  @Post()
  @ApiOperation({ summary: 'Create an itinerary (ITN-01)' })
  create(@GetUser() user: AuthUser, @Body() dto: CreateItineraryDto) {
    return this.itinerariesService.create(getUserId(user), dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my itineraries (ITN-03)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({
    name: 'sort',
    required: false,
    type: String,
description:
      'updatedAt, -updatedAt, createdAt, -createdAt, startDate, -startDate, title, -title',  })
  list(@GetUser() user: AuthUser, @Query() query: ListItinerariesQueryDto) {
    return this.itinerariesService.listMine(getUserId(user), query);
  }

  @Get(':id')
  @IdParam
  @ApiOperation({
    summary: 'Get one of my itineraries with days and city groups (ITN-03)',
  })
  getOne(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.itinerariesService.getMine(id, getUserId(user));
  }

  @Patch(':id')
  @IdParam
  @ApiOperation({
    summary: 'Edit an itinerary, including public/private (ITN-01, ITN-20)',
  })
  update(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateItineraryDto,
  ) {
    return this.itinerariesService.update(id, getUserId(user), dto);
  }

  @Delete(':id')
  @IdParam
  @ApiOperation({
    summary: 'Delete an itinerary and everything inside it (ITN-01)',
  })
  remove(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.itinerariesService.deleteMine(id, getUserId(user));
  }

  // ───── Days ─────

  @Post(':id/days')
  @IdParam
  @ApiOperation({ summary: 'Add a day, max 60 (ITN-05)' })
  addDay(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AddDayDto,
  ) {
    return this.itinerariesService.addDay(id, getUserId(user), dto);
  }

  // MUST stay above ':id/days/:dayId' (static route before :param route)
  @Patch(':id/days/reorder')
  @IdParam
  @ApiOperation({ summary: 'Reorder days (ITN-08)' })
  reorderDays(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ReorderDaysDto,
  ) {
    return this.itinerariesService.reorderDays(id, getUserId(user), dto);
  }

  @Patch(':id/days/:dayId')
  @IdParam
  @DayIdParam
  @ApiOperation({ summary: 'Edit a day (ITN-05)' })
  updateDay(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('dayId', ParseObjectIdPipe) dayId: Types.ObjectId,
    @Body() dto: UpdateDayDto,
  ) {
    return this.itinerariesService.updateDay(id, dayId, getUserId(user), dto);
  }

  @Delete(':id/days/:dayId')
  @IdParam
  @DayIdParam
  @ApiOperation({ summary: 'Delete a day; later days are renumbered (ITN-07)' })
  deleteDay(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('dayId', ParseObjectIdPipe) dayId: Types.ObjectId,
  ) {
    return this.itinerariesService.deleteDay(id, dayId, getUserId(user));
  }
}
