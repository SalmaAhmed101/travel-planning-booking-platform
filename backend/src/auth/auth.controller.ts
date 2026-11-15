import { Controller, Get } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { AllowPendingPasswordChange } from './decorators/allow-pending-password-change.decorator';
import type { AuthUser } from './interfaces/auth-user.interface';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  // ACC-19: the frontend reads the current user from here (tokens stay in httpOnly cookies)
  @Get('me')
  @AllowPendingPasswordChange()
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Current authenticated user (ACC-04, ACC-19)' })
  @ApiOkResponse({ description: 'The logged-in user' })
  @ApiUnauthorizedResponse({ description: 'Not logged in or session expired' })
  getProfile(@CurrentUser() user: AuthUser) {
    return user;
  }
}