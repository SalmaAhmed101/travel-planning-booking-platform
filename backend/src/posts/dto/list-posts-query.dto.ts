import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PostStatus } from '../../common/enums';

export class ListPostsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by one tag' })
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional({
    description: 'Keyword search in title, content and tags (BLG-09)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    enum: PostStatus,
    description: 'Only used by /posts/mine',
  })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;
}