import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CommentDto {
  @ApiProperty({ example: 'Great post, thanks for sharing!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  content: string;
}
