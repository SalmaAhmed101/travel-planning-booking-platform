import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class AddAvailabilityDto {
  @ApiProperty({ example: '2026-12-01', description: 'First bookable night (inclusive), YYYY-MM-DD' })
  @IsString()
  @Matches(DATE_ONLY, { message: 'from must be a date in YYYY-MM-DD format' })
  from: string;

  @ApiProperty({
    example: '2026-12-31',
    description: 'End of the range (exclusive, i.e. the last check-out day), YYYY-MM-DD',
  })
  @IsString()
  @Matches(DATE_ONLY, { message: 'to must be a date in YYYY-MM-DD format' })
  to: string;
}