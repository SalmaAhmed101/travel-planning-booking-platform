import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// ACC-09: only these three fields can be edited; anything else is rejected
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: '[M2] Sara Ali' })
  @ValidateIf((o) => o.fullName !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Name cannot be empty' })
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({
    example: '+201001234567',
    nullable: true,
    description:
      'Digits with optional leading +, spaces or dashes; null or "" clears it',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9][0-9\s-]{6,19}$/, {
    message:
      'Phone number must contain 7 to 20 digits, optionally starting with +',
  })
  phone?: string | null;

  @ApiPropertyOptional({
    example: 'EGP',
    description: 'One of GET /api/currencies',
  })
  @ValidateIf((o) => o.preferredCurrency !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(3, 3, { message: 'Currency must be a 3-letter code' })
  preferredCurrency?: string;
}