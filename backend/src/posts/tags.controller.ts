import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { PostsService } from './posts.service';

@ApiTags('Tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly postsService: PostsService) {}

  @Public()
  @Get(':tag/posts')
  @ApiOperation({ summary: 'Published posts with one tag (BLG-08)' })
  @ApiParam({ name: 'tag', type: String })
  listByTag(
    @Param('tag') tag: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.postsService.listByTag(tag, query);
  }
}