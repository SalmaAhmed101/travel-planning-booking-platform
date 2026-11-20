import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { GetUser, Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { TransportCostsService } from './transport-costs.service';
import {
  CreateTransportCostDto,
  UpdateTransportCostDto,
} from './dto/transport-cost.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Transport costs')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller()
export class TransportCostsController {
  constructor(private readonly transportCostsService: TransportCostsService) {}

  @Post('itineraries/:id/transport-costs')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({ summary: 'Add an intercity transport cost (ITN-16)' })
  create(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CreateTransportCostDto,
  ) {
    return this.transportCostsService.create(id, getUserId(user), dto);
  }

  @Patch('transport-costs/:id')
  @ApiParam({ name: 'id', type: String, description: 'Transport cost id' })
  @ApiOperation({ summary: 'Edit a transport cost (ITN-16)' })
  update(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateTransportCostDto,
  ) {
    return this.transportCostsService.update(id, getUserId(user), dto);
  }

  @Delete('transport-costs/:id')
  @ApiParam({ name: 'id', type: String, description: 'Transport cost id' })
  @ApiOperation({ summary: 'Delete a transport cost (ITN-16)' })
  remove(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.transportCostsService.remove(id, getUserId(user));
  }
}
