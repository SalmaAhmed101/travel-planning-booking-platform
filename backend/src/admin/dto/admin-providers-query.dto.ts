import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ProviderType } from '../../common/enums';

export const PROVIDER_STATUSES = ['active', 'inactive'] as const;

// ACC-15 / ACC-13: list hotels and airlines for the admin; page size is fixed at 10 (GEN-05)
export class AdminProvidersQueryDto {
  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    enum: ProviderType,
    description: 'Only hotels or only airlines (both when omitted)',
  })
  @IsOptional()
  @IsEnum(ProviderType)
  type?: ProviderType;

  @ApiPropertyOptional({ description: 'Matches the name (case-insensitive)' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: PROVIDER_STATUSES })
  @IsOptional()
  @IsIn(PROVIDER_STATUSES, { message: 'status must be active or inactive' })
  status?: (typeof PROVIDER_STATUSES)[number];
}
