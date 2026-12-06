import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';

export class AnalyticsQueryDto {
  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Period start date, inclusive (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'from must be a valid date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Period end date, inclusive (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'to must be a valid date (YYYY-MM-DD)' })
  to?: string;

  @ApiPropertyOptional({
    enum: ['all', 'airline', 'hotel'],
    default: 'all',
    description: 'Filter analytics by provider type',
  })
  @IsOptional()
  @IsIn(['all', 'airline', 'hotel'])
  providerType?: 'all' | 'airline' | 'hotel' = 'all';
}
