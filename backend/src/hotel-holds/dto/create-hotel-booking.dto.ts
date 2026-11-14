import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class HoldRoomDto {
  @ApiProperty({ example: '665f1c2e8b3a4d0012ab34cd', description: 'Room id' })
  @IsMongoId()
  roomId: string;

  @ApiProperty({ example: 2, description: 'Adults staying in this room' })
  @IsInt()
  @Min(0)
  @Max(20)
  adults: number;

  @ApiPropertyOptional({
    type: [Number],
    example: [],
    description: 'Ages of the children staying in this room (0 to 17)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(17, { each: true })
  childrenAges?: number[];
}

export class CreateHotelBookingDto {
  @ApiProperty({ example: '665f1c2e8b3a4d0012ab34ce', description: 'Hotel id' })
  @IsMongoId()
  hotelId: string;

  @ApiProperty({ example: '2026-12-28', description: 'Check-in date (first night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkIn must be a date in YYYY-MM-DD format' })
  checkIn: string;

  @ApiProperty({ example: '2026-12-30', description: 'Check-out date (not a night), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'checkOut must be a date in YYYY-MM-DD format' })
  checkOut: string;

  @ApiProperty({ type: [HoldRoomDto], description: 'Rooms of this hotel to hold, all for the same dates' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => HoldRoomDto)
  rooms: HoldRoomDto[];
}