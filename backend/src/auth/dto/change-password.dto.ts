import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_REGEX,
  PASSWORD_RULE_MESSAGE,
} from '../utils/password.util';

// ACC-08 (also used to replace a temporary password, ACC-07a / ACC-13)
export class ChangePasswordDto {
  @ApiProperty({ example: 'Travel2026' })
  @IsString()
  @IsNotEmpty({ message: 'Current password is required' })
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty({ example: 'NewTravel2027', description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}