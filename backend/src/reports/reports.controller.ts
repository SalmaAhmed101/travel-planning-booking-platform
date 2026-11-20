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
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreateReportDto } from './dto/create-report.dto';
import { HideContentDto } from './dto/hide-content.dto';
import { ListReportsQueryDto } from './dto/list-reports-query.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { ModerationService } from './moderation.service';
import { ReportsService } from './reports.service';

const TYPE_PARAM = {
  name: 'type',
  enum: ['post', 'comment', 'review', 'itinerary'],
};

@ApiTags('Reports & moderation')
@ApiCookieAuth()
@Controller()
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly moderationService: ModerationService,
  ) {}

  @Post('reports')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Report content, once per item (GEN-09)' })
  @ApiConflictResponse({ description: 'Already reported' })
  @ApiNotFoundResponse({ description: 'Content not found' })
  create(@Body() dto: CreateReportDto, @CurrentUser() user: AuthUser) {
    return this.reportsService.create(user.id, dto);
  }

  @Get('admin/reports')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin: list reports (GEN-09, GEN-10)' })
  @ApiForbiddenResponse({ description: 'Admins only' })
  list(@Query() query: ListReportsQueryDto) {
    return this.reportsService.list(query);
  }

  @Patch('admin/reports/:id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin: resolve a report (GEN-10)' })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Report not found' })
  resolve(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ResolveReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.resolve(id, user.id, dto);
  }

  @Patch('admin/content/:type/:id/hide')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin: hide content (GEN-10)' })
  @ApiParam(TYPE_PARAM)
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Content not found' })
  hide(
    @Param('type') type: string,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: HideContentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.moderationService.hide(type, id, user.id, dto?.hidden ?? true);
  }

  @Delete('admin/content/:type/:id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin: delete content (GEN-10)' })
  @ApiParam(TYPE_PARAM)
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Content not found' })
  remove(
    @Param('type') type: string,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.moderationService.remove(type, id, user.id);
  }
}