import { ApiProperty, OmitType } from '@nestjs/swagger';
import { CancellationTierDto } from '../../policies/dto/policy.dto';
import {
  FlightSearchCabinDto,
  FlightSearchResultDto,
} from './search-flights.dto';

class FlightDetailsCabinDto extends FlightSearchCabinDto {
  @ApiProperty({
    example: 1,
    description: 'Checked bags included in the cabin fare.',
  })
  freeBaggageCount: number;

  @ApiProperty({
    example: 23,
    description:
      'Maximum weight in kilograms for each included or extra bag in this cabin.',
  })
  maxBagWeightKg: number;
}

class FlightExtraBaggagePolicyDto {
  @ApiProperty({ example: 35 })
  extraBagFee: number;

  @ApiProperty({ example: 2 })
  maxExtraBags: number;

  @ApiProperty({ example: 'USD' })
  currency: string;

  @ApiProperty({ example: '' })
  notes: string;
}

class FlightCancellationPolicyDto {
  @ApiProperty({ type: [CancellationTierDto] })
  tiers: CancellationTierDto[];

  @ApiProperty({ example: 'Refunds go to the original payment method.' })
  notes: string;
}

export class FlightDetailsDto extends OmitType(FlightSearchResultDto, [
  'cabins',
  'searchFare',
  'durationMinutes',
] as const) {
  @ApiProperty({
    example: 320,
    description: 'Elapsed flight duration in minutes.',
  })
  durationMinutes: number;

  @ApiProperty({
    type: [FlightDetailsCabinDto],
    description:
      'All configured cabins, including sold-out cabins with zero available seats.',
  })
  cabins: FlightDetailsCabinDto[];

  @ApiProperty({
    type: FlightExtraBaggagePolicyDto,
    nullable: true,
    description: 'Airline extra-baggage charges and count limit, when present.',
  })
  extraBaggagePolicy: FlightExtraBaggagePolicyDto | null;

  @ApiProperty({ type: FlightCancellationPolicyDto })
  cancellationPolicy: FlightCancellationPolicyDto;
}
