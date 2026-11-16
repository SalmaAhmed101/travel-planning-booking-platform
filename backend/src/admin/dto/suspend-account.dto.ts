import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SuspendAccountDto {
  @ApiPropertyOptional({
    example: 'Abusive content',
    description: 'Stored in the audit log',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}