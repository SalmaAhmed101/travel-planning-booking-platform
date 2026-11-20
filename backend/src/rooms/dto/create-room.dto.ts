import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRoomDto {
  @ApiProperty({ example: 'M4-101', description: 'Room number or name, unique within the hotel' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  roomNumber: string;

  @ApiProperty({ example: 'Deluxe Double' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  type: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(20)
  beds: number;

  @ApiProperty({ example: 2, minimum: 1, description: 'Maximum number of guests' })
  @IsInt()
  @Min(1)
  @Max(20)
  maxOccupancy: number;

  @ApiProperty({ example: 120.5, description: 'Price per night, must be greater than 0' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(1000000)
  pricePerNight: number;
}