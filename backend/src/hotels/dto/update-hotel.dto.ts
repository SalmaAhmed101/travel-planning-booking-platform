import { PartialType } from '@nestjs/swagger';
import { CreateHotelDto } from './create-hotel.dto';

// Every create field becomes optional; photos and isActive are not editable here.
export class UpdateHotelDto extends PartialType(CreateHotelDto) {}