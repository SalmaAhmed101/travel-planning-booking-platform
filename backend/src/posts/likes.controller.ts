import { Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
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
import { LikesService } from './likes.service';

@ApiTags('Likes')
@ApiCookieAuth()
@Controller('posts')
export class LikesController {
  constructor(private readonly likesService: LikesService) {}

  @Get(':id/like')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Did I like this post, and the like count (BLG-06)' })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Post not found' })
  status(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.likesService.status(id, user.id);
  }

  @Post(':id/like')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Like a post once (BLG-06)' })
  @ApiParam({ name: 'id', type: String })
  @ApiConflictResponse({ description: 'Already liked' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  like(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.likesService.like(id, user.id);
  }

  @Delete(':id/like')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Unlike a post (BLG-06)' })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'You have not liked this post' })
  unlike(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.likesService.unlike(id, user.id);
  }
}