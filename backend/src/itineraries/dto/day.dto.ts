import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class AddDayDto {
  @ApiProperty({ example: 'cairo', description: 'City key from /api/cities' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  city: string;

  @ApiPropertyOptional({ example: 'Pyramids & Sphinx', maxLength: 100 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({
    example: 1,
    description:
      'Insert at this day number (1-based). Leave empty to add at the end.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  position?: number;
}

// Editing a day: same fields, all optional, but you cannot move it with PATCH (use reorder)
export class UpdateDayDto extends PartialType(
  OmitType(AddDayDto, ['position'] as const),
) {}

export class ReorderDaysDto {
  @ApiProperty({
    type: [String],
    description: 'ALL day ids of the itinerary, in the new order',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsMongoId({ each: true })
  dayIds: string[];
}
