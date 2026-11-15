import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { AllowPendingPasswordChange } from './decorators/allow-pending-password-change.decorator';
import type { AuthUser } from './interfaces/auth-user.interface';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Register a traveler account (ACC-01)' })
  @ApiCreatedResponse({ description: 'Account created' })
  @ApiBadRequestResponse({
    description: 'Invalid email, password rules broken or consent missing',
  })
  @ApiConflictResponse({ description: 'Email already registered' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Log in; sets httpOnly access and refresh cookies (ACC-04, ACC-05, ACC-19)',
  })
  @ApiOkResponse({ description: 'Logged in: { user, homePath }' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  @ApiForbiddenResponse({ description: 'Account suspended or deactivated' })
  @ApiResponse({
    status: 423,
    description: 'Locked for 15 minutes after 5 failed attempts',
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, body } = await this.authService.login(dto);
    this.authService.setAuthCookies(res, tokens);
    return body;
  }

  @Patch('change-password')
  @AllowPendingPasswordChange()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Change own password; also replaces a temporary password (ACC-08, ACC-07a)',
  })
  @ApiOkResponse({ description: 'Password changed' })
  @ApiBadRequestResponse({
    description: 'Current password wrong, or new password breaks the rules',
  })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  // ACC-19: the frontend reads the current user from here (tokens stay in httpOnly cookies)
  @Get('me')
  @AllowPendingPasswordChange()
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Current authenticated user (ACC-04, ACC-19)' })
  @ApiOkResponse({ description: '{ user, homePath }' })
  @ApiUnauthorizedResponse({ description: 'Not logged in or session expired' })
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user.id);
  }
}