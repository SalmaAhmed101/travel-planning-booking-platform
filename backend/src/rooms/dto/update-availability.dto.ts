import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export enum AvailabilityAction {
  BLOCK = 'block',
  UNBLOCK = 'unblock',
  REMOVE_RANGE = 'removeRange',
}

export class UpdateAvailabilityDto {
  @ApiProperty({
    enum: AvailabilityAction,
    example: AvailabilityAction.BLOCK,
    description:
      'block: block dates. unblock: remove a blocked range. removeRange: remove a bookable range. ' +
      'unblock and removeRange need from/to to match an existing range exactly.',
  })
  @IsEnum(AvailabilityAction)
  action: AvailabilityAction;

  @ApiProperty({ example: '2027-01-05', description: 'First night (inclusive), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'from must be a date in YYYY-MM-DD format' })
  from: string;

  @ApiProperty({ example: '2027-01-08', description: 'End of the range (exclusive), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'to must be a date in YYYY-MM-DD format' })
  to: string;

  @ApiPropertyOptional({ example: 'Maintenance', description: 'Reason, only used when blocking' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}