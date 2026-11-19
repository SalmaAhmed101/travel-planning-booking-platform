import { ApiProperty } from '@nestjs/swagger';
import { FlightStatus } from '../../common/enums';

export class FlightResponseDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439013' })
  id: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439014' })
  airlineId: string;

  @ApiProperty({ example: 'MS777' })
  flightNumber: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  departureAirportId: string;

  @ApiProperty({ example: '507f1f77bcf86cd799439012' })
  arrivalAirportId: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2027-07-01T11:00:00.000Z',
  })
  departureTime: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2027-07-01T16:20:00.000Z',
  })
  arrivalTime: Date;

  @ApiProperty({ type: String, format: 'date', example: '2027-07-01' })
  departureLocalDate: string;

  @ApiProperty({ enum: FlightStatus, example: FlightStatus.SCHEDULED })
  status: FlightStatus;
}
