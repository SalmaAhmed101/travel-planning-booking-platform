import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CancelFlightDto {
  @ApiProperty({
    type: Boolean,
    example: true,
    description:
      'Must be true to confirm cancellation of the scheduled flight.',
  })
  @Equals(true, { message: 'confirm must be true to cancel the flight' })
  confirm: true;

  @ApiPropertyOptional({
    example: 'Aircraft maintenance',
    description: 'Optional reason forwarded to the booking workflow.',
    maxLength: 500,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason?: string;
}
