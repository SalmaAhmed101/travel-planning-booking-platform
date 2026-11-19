import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsPositive,
} from 'class-validator';

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class CancellationTierDto {
  @ApiProperty({
    example: 7,
    description:
      'Minimum days before departure/check-in for this tier to apply',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minDaysBefore: number;

  @ApiProperty({
    example: 100,
    minimum: 0,
    maximum: 100,
    description: 'Refund percentage (0 to 100)',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage: number;

  @ApiPropertyOptional({
    example: 'Full refund when cancelled at least 7 days in advance',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class UpdateAirlineBaggagePolicyDto {
  @ApiProperty({
    example: 35,
    description: 'Fee per extra checked bag (> 0, platform currency)',
  })
  @Type(() => Number)
  @IsNumber()
  @IsPositive({ message: 'extraBagFee must be greater than 0' })
  extraBagFee: number;

  @ApiPropertyOptional({
    example: 10,
    default: 0,
    description: 'Optional fee per extra kg (platform currency)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  extraKgFee?: number = 0;

  @ApiPropertyOptional({ example: 3, default: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  maxExtraBags?: number = 3;

  @ApiPropertyOptional({ example: 23, default: 23 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  maxExtraWeightKg?: number = 23;

  @ApiPropertyOptional({
    example: 'Each extra bag matches the cabin free baggage weight limit.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateAirlineCancellationPolicyDto {
  @ApiProperty({
    type: [CancellationTierDto],
    example: [
      { minDaysBefore: 14, refundPercentage: 100, description: 'Full refund' },
      { minDaysBefore: 3, refundPercentage: 50, description: '50% refund' },
      { minDaysBefore: 0, refundPercentage: 0, description: 'Non-refundable' },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  cancellationTiers: CancellationTierDto[];

  @ApiPropertyOptional({
    example: 'Refunds are issued to the original payment method.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cancellationNotes?: string;
}

export class UpdateHotelPoliciesDto {
  @ApiProperty({
    example: '15:00',
    description: 'Check-in time in 24h HH:mm format',
  })
  @IsString()
  @Matches(HH_MM_REGEX, {
    message: 'checkInTime must be in HH:mm (24-hour) format',
  })
  checkInTime: string;

  @ApiProperty({
    example: '11:00',
    description: 'Check-out time in 24h HH:mm format',
  })
  @IsString()
  @Matches(HH_MM_REGEX, {
    message: 'checkOutTime must be in HH:mm (24-hour) format',
  })
  checkOutTime: string;

  @ApiProperty({
    type: [CancellationTierDto],
    example: [
      {
        minDaysBefore: 7,
        refundPercentage: 100,
        description: 'Free cancellation up to 7 days prior',
      },
      {
        minDaysBefore: 2,
        refundPercentage: 50,
        description: '50% refund up to 2 days prior',
      },
      {
        minDaysBefore: 0,
        refundPercentage: 0,
        description: 'No refund within 48 hours',
      },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  cancellationTiers: CancellationTierDto[];

  @ApiPropertyOptional({
    example: 'Late check-out is subject to availability.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  hotelNotes?: string;

  @ApiPropertyOptional({ example: 'Cancellation times are evaluated in UTC.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cancellationNotes?: string;
}

//Defines request validation and Swagger schemas for
// all 3 policy endpoints (baggage-policy, cancellation-policy, and hotels/:id/policies).
//  Enforces strict 24-hour HH:mm time format for check-in/out and valid percentages (0–100).
