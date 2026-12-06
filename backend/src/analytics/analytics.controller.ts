import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators';
import { Role } from '../common/enums';
import { AnalyticsService } from './analytics.service';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

@ApiTags('Admin Analytics')
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  @Roles(Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Bookings and revenue analytics per provider over a selected period (admin only) - BON-01',
  })
  @ApiOkResponse({ description: 'Summary totals and per-provider analytics' })
  @ApiBadRequestResponse({ description: 'Invalid date range' })
  @ApiForbiddenResponse({ description: 'Admin only' })
  getAnalytics(@Query() query: AnalyticsQueryDto) {
    return this.analyticsService.getAdminAnalytics(query);
  }
}
