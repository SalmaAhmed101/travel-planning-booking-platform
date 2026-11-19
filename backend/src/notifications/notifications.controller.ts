import { Controller, Get, Param, Patch, Query } from '@nestjs/common';

import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiCookieAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'My notifications, newest first (GEN-01)' })
  @ApiOkResponse({ description: 'Paginated list of my notifications' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.list(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Number of my unread notifications (GEN-01)' })
  @ApiOkResponse({ description: '{ count: number }' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notificationsService.unreadCount(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one of my notifications as read (GEN-01)' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ description: 'The updated notification' })
  @ApiNotFoundResponse({ description: 'Not found or not mine' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.notificationsService.markRead(user.id, id);
  }
}
