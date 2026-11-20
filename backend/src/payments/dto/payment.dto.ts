import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId } from 'class-validator';
import { BookingType } from '../../common/enums';

export class CreatePaymentDto {
  @ApiProperty({
    enum: BookingType,
    example: BookingType.FLIGHT,
    description: 'Type of booking being paid for (FLIGHT or HOTEL)',
  })
  @IsEnum(BookingType)
  bookingType: BookingType;

  @ApiProperty({
    example: '665f1b2c3d4e5f6a7b8c9d0e',
    description: 'MongoDB ObjectId of the PENDING_PAYMENT booking',
  })
  @IsMongoId()
  bookingId: string;
}
