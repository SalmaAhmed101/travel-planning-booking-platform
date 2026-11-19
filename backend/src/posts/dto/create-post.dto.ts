import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PostStatus } from '../../common/enums';

export class CreatePostDto {
  @ApiProperty({ example: 'Three days in Cairo' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @ApiProperty({ example: 'Here is what I loved about the trip...' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  content: string;

  @ApiPropertyOptional({ enum: PostStatus, default: PostStatus.DRAFT })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;

  @ApiPropertyOptional({ type: [String], example: ['egypt', 'food'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5, { message: 'A post can have at most 5 tags' })
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  tags?: string[];
}
