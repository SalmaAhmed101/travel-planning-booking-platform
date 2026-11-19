import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PostStatus } from '../../common/enums';

export class ListPostsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by one tag' })
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional({
    enum: PostStatus,
    description: 'Only used by /posts/mine',
  })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;
}
