import { PartialType, PickType } from '@nestjs/swagger';
import { CreateFlightDto } from './create-flight.dto';

export class UpdateFlightDto extends PartialType(
  PickType(CreateFlightDto, [
    'departureAirportId',
    'arrivalAirportId',
    'departureDateTime',
    'arrivalDateTime',
  ] as const),
  { skipNullProperties: false },
) {}
