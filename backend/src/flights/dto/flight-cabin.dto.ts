import { ApiProperty, PartialType, PickType } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNumber, Max, Min, ValidateBy } from 'class-validator';
import { CabinClass } from '../../common/enums';

export class CreateFlightCabinDto {
  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  @IsEnum(CabinClass)
  cabinClass: CabinClass;

  @ApiProperty({ example: 120, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  seatCount: number;

  @ApiProperty({
    example: 249.5,
    minimum: 0.01,
    description: 'Fare in platform currency, with up to two decimal places.',
  })
  @ValidateBy({
    name: 'isCabinPrice',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= 0.01 &&
        value === Number(value.toFixed(2)),
      defaultMessage: () =>
        'price must be positive with up to two decimal places',
    },
  })
  price: number;

  @ApiProperty({ example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  freeBaggageCount: number;

  @ApiProperty({
    example: 23,
    minimum: 0,
    description: 'Maximum weight per bag in kilograms.',
  })
  @IsNumber()
  @Min(0)
  maxBagWeightKg: number;
}

export class UpdateFlightCabinDto extends PartialType(
  PickType(CreateFlightCabinDto, [
    'seatCount',
    'price',
    'freeBaggageCount',
    'maxBagWeightKg',
  ] as const),
  { skipNullProperties: false },
) {}

export class FlightCabinResponseDto extends CreateFlightCabinDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439015' })
  id: string;

  @ApiProperty({
    example: 'USD',
    description: 'Platform currency at creation.',
  })
  currency: string;

  @ApiProperty({ example: 0, minimum: 0 })
  bookedSeats: number;

  @ApiProperty({ example: 0, minimum: 0 })
  heldSeats: number;
}
