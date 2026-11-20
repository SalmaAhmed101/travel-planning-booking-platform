import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const TIME_24H = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_MESSAGE = 'time must be in 24-hour HH:mm format, e.g. 09:30';

export class CreateActivityDto {
  @ApiProperty({ example: 'Visit the Pyramids', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: '09:30', description: 'HH:mm, 24-hour' })
  @IsOptional()
  @Matches(TIME_24H, { message: TIME_MESSAGE })
  startTime?: string;

  @ApiPropertyOptional({ example: '11:00', description: 'HH:mm, 24-hour' })
  @IsOptional()
  @Matches(TIME_24H, { message: TIME_MESSAGE })
  endTime?: string;

  @ApiPropertyOptional({ example: 'Giza Plateau', maxLength: 150 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  location?: string;
}

export class UpdateActivityDto extends PartialType(CreateActivityDto) {}
