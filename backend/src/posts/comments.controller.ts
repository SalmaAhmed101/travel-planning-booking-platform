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
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CommentsService } from './comments.service';
import { CommentDto } from './dto/comment.dto';

@ApiTags('Comments')
@ApiCookieAuth()
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post('posts/:id/comments')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Comment on a published post (BLG-05)' })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Post not found, draft or hidden' })
  create(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.commentsService.create(id, user.id, dto);
  }

  @Public()
  @Get('posts/:id/comments')
  @ApiOperation({ summary: 'List comments of a published post (BLG-05)' })
  @ApiParam({ name: 'id', type: String })
  list(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: PaginationQueryDto,
  ) {
    return this.commentsService.listForPost(id, query);
  }

  @Patch('comments/:id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Edit my own comment (BLG-07)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Not your comment' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: CommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.commentsService.update(id, user.id, dto);
  }

  @Delete('comments/:id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Delete my own comment (BLG-07)' })
  @ApiParam({ name: 'id', type: String })
  @ApiForbiddenResponse({ description: 'Not your comment' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  remove(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.commentsService.remove(id, user.id);
  }
}
