import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional, IsString } from 'class-validator';

export class ChangeFlightDto {
  @ApiProperty({
    example: '665f1b2c3d4e5f6a7b8c9d0e',
    description:
      'MongoDB ObjectId of the replacement scheduled flight (same route and cabin)',
  })
  @IsMongoId()
  newFlightId: string;

  @ApiPropertyOptional({
    example: 'pi_3abc...',
    description:
      'Stripe PaymentIntent ID after paying a positive fare difference (step 2)',
  })
  @IsOptional()
  @IsString()
  confirmPaymentIntentId?: string;
}

export class ChangeFlightPreviewQueryDto {
  @ApiProperty({
    example: '665f1b2c3d4e5f6a7b8c9d0e',
    description: 'Target replacement flight ObjectId',
  })
  @IsMongoId()
  newFlightId: string;
}
