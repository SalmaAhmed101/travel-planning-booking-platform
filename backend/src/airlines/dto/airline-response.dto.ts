import { ApiProperty } from '@nestjs/swagger';

export class AirlineResponseDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  id: string;

  @ApiProperty({ example: 'Example Airlines' })
  name: string;

  @ApiProperty({ example: 'EX' })
  code: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  logoUrl: string | null;

  @ApiProperty({ example: true })
  isActive: boolean;
}
