import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetRoomStatusDto {
  @ApiProperty({
    example: false,
    description: 'false hides the room from search and holds; true makes it bookable again',
  })
  @IsBoolean()
  isActive: boolean;
}