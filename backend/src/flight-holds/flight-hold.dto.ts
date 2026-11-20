import { ApiProperty, PickType } from '@nestjs/swagger';
import { BookingStatus } from '../common/enums';
import { FlightBookingSummaryDto } from '../flights/dto/flight-passenger-details.dto';

export class FlightHoldResponseDto extends PickType(FlightBookingSummaryDto, [
  'seatedPassengers',
  'basePrice',
  'baggageFee',
  'totalAmount',
  'currency',
] as const) {
  @ApiProperty({ example: '507f1f77bcf86cd799439013' })
  bookingId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439013' })
  holdId: string;

  @ApiProperty({ enum: [BookingStatus.PENDING_PAYMENT] })
  status: BookingStatus.PENDING_PAYMENT;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'UTC deadline, ten minutes after the reservation was made.',
  })
  holdExpiresAt: Date;
}
