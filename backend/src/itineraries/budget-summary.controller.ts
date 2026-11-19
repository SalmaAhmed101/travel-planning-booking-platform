import { Controller, Get, Param, Query } from '@nestjs/common';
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
import { BudgetSummaryService } from './budget-summary.service';
import { BudgetSummaryQueryDto } from './dto/budget-summary-query.dto';
import { getUserId } from './utils/current-user.util';

@ApiTags('Budgets')
@ApiCookieAuth('jwt')
@Roles(Role.USER)
@Controller('itineraries')
export class BudgetSummaryController {
  constructor(private readonly budgetSummaryService: BudgetSummaryService) {}

  @Get(':id/budget-summary')
  @ApiParam({ name: 'id', type: String, description: 'Itinerary id' })
  @ApiOperation({
    summary:
      'Budget totals by category, day and city, converted to one currency (ITN-14, ITN-18)',
  })
  summary(
    @GetUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: BudgetSummaryQueryDto,
  ) {
    return this.budgetSummaryService.getSummary(
      id,
      getUserId(user),
      user.preferredCurrency,
      query.currency,
    );
  }
}
