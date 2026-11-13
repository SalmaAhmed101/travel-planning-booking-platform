import { PartialType, PickType } from '@nestjs/swagger';
import { CreateRoomDto } from './create-room.dto';

// Only beds, occupancy and price are editable here (HTL-05).
// Room number, type and availability are not accepted.
export class UpdateRoomDto extends PartialType(
  PickType(CreateRoomDto, ['beds', 'maxOccupancy', 'pricePerNight'] as const),
) {}