import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId } from 'class-validator';
import { BookingType } from '../../common/enums';

export class AttachBookingDto {
  @ApiProperty({
    description: 'Id of the itinerary day to attach the booking to',
  })
  @IsMongoId()
  dayId: string;

  @ApiProperty({ enum: BookingType, example: BookingType.FLIGHT })
  @IsEnum(BookingType)
  bookingType: BookingType;

  @ApiProperty({ description: 'Id of YOUR confirmed flight or hotel booking' })
  @IsMongoId()
  bookingId: string;
}
