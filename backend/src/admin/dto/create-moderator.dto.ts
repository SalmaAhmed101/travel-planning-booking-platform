import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '../../common/enums';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
} from '../../auth/utils/password.util';

export const MODERATOR_ROLES = [
  Role.HOTEL_MODERATOR,
  Role.AIRLINE_MODERATOR,
] as const;

// ACC-13
export class CreateModeratorDto {
  @ApiProperty({ example: '[M2] Hotel Mod' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Name is required' })
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'hotel.mod@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email must be a valid email address' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ enum: MODERATOR_ROLES, example: Role.HOTEL_MODERATOR })
  @IsIn(MODERATOR_ROLES, {
    message: 'Role must be HOTEL_MODERATOR or AIRLINE_MODERATOR',
  })
  role: (typeof MODERATOR_ROLES)[number];

  @ApiProperty({
    description:
      'Id of the hotel (hotel moderator) or airline (airline moderator)',
  })
  @IsMongoId({ message: 'providerId must be a valid id' })
  providerId: string;

  @ApiProperty({ example: 'TempPass123', description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_RULE_MESSAGE })
  temporaryPassword: string;
}