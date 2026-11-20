import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

export class BudgetSummaryQueryDto {
  @ApiPropertyOptional({
    example: 'USD',
    description:
      'Display currency (3-letter code). Defaults to your preferred currency.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be a 3-letter code like USD',
  })
  currency?: string;
}
