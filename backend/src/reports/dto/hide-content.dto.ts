import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class HideContentDto {
  @ApiPropertyOptional({
    default: true,
    description: 'true hides the content (default), false shows it again',
  })
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}