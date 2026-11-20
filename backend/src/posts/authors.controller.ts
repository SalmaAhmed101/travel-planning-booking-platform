import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Public } from '../common/decorators/public.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { PostsService } from './posts.service';

@ApiTags('Authors')
@Controller('authors')
export class AuthorsController {
  constructor(private readonly postsService: PostsService) {}

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Public author page with published posts (BLG-12)' })
  @ApiParam({ name: 'id', type: String })
  @ApiNotFoundResponse({ description: 'Author not found' })
  getAuthor(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Query() query: PaginationQueryDto,
  ) {
    return this.postsService.getAuthorPage(id, query);
  }
}