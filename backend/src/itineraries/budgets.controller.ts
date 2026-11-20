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
import { BudgetsService } from './budgets.service';
import { CreateBudgetDto, UpdateBudgetDto } from './dto/budget.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Budgets')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller()
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Post('itineraries/:id/days/:dayId/budgets')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiParam({ name: 'dayId', type: String, description: 'Day id' })
  @ApiOperation({ summary: 'Add a budget entry to a day (ITN-14)' })
  create(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Param('dayId', ParseObjectIdPipe) dayId: Types.ObjectId,
    @Body() dto: CreateBudgetDto,
  ) {
    return this.budgetsService.create(id, dayId, getUserId(user), dto);
  }

  @Patch('budgets/:id')
  @ApiParam({ name: 'id', type: String, description: 'Budget entry id' })
  @ApiOperation({ summary: 'Edit a budget entry (ITN-14)' })
  update(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: UpdateBudgetDto,
  ) {
    return this.budgetsService.update(id, getUserId(user), dto);
  }

  @Delete('budgets/:id')
  @ApiParam({ name: 'id', type: String, description: 'Budget entry id' })
  @ApiOperation({ summary: 'Delete a budget entry (ITN-14)' })
  remove(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.budgetsService.remove(id, getUserId(user));
  }
}
