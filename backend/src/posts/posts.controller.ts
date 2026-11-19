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
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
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
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { CreatePostDto } from './dto/create-post.dto';
import { ListPostsQueryDto } from './dto/list-posts-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostsService } from './posts.service';

@ApiTags('Posts')
@ApiCookieAuth()
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Create a post as draft or published (BLG-01)' })
  @ApiOkResponse({ description: 'The created post' })
  @ApiBadRequestResponse({
    description: 'Invalid input, e.g. more than 5 tags',
  })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.postsService.create(user.id, dto);
  }

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Browse published posts, optional tag filter (BLG-02)',
  })
  @ApiOkResponse({ description: 'Paginated published posts, newest first' })
  list(@Query() query: ListPostsQueryDto) {
    return this.postsService.listPublished(query);
  }

  // must stay above @Get(':id')
  @Get('mine')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'My posts including drafts (BLG-03)' })
  @ApiOkResponse({ description: 'Paginated list of my posts' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  mine(@CurrentUser() user: AuthUser, @Query() query: ListPostsQueryDto) {
    return this.postsService.listMine(user.id, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Single post page (BLG-02)' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ description: 'The post' })
  @ApiNotFoundResponse({ description: 'Not found, or a draft/hidden post' })
  findOne(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.postsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.USER)
  @ApiOperation({
    summary: 'Edit my own post, including tags and status (BLG-04, BLG-08)',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ description: 'The updated post' })
  @ApiForbiddenResponse({ description: 'Not your post' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  update(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(id, user.id, dto);
  }

  @Delete(':id')
  @Roles(Role.USER)
  @ApiOperation({ summary: 'Delete my own post (BLG-04)' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({ description: 'Post deleted' })
  @ApiForbiddenResponse({ description: 'Not your post' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  remove(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.postsService.remove(id, user.id);
  }
}
