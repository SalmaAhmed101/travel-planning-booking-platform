import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const lowerTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const upperTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateTransportCostDto {
  @ApiProperty({ example: 'cairo' })
  @Transform(lowerTrim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  fromCity: string;

  @ApiProperty({ example: 'luxor' })
  @Transform(lowerTrim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  toCity: string;

  @ApiPropertyOptional({
    example: 'train',
    description: 'flight, train, bus, ...',
    maxLength: 30,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  mode?: string;

  @ApiProperty({ example: 1500, description: 'Max 2 decimals' })
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000000)
  amount: number;

  @ApiProperty({ example: 'EGP' })
  @Transform(upperTrim)
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be a 3-letter code like EGP',
  })
  currency: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  description?: string;
}

export class UpdateTransportCostDto extends PartialType(
  CreateTransportCostDto,
) {}
