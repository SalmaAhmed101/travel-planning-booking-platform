import { Body, Controller, Delete, Get, Patch, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { getAuthConfig } from '../auth/auth.config';
import { clearAuthCookies } from '../auth/utils/auth-cookies.util';

@ApiTags('Users')
@ApiCookieAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'My profile (owner-only, ACC-11)' })
  @ApiOkResponse({ description: 'Profile of the logged-in user' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  getMe(@CurrentUser() user: AuthUser) {
    return this.usersService.getProfile(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Edit name, phone and preferred currency (ACC-09)' })
  @ApiOkResponse({ description: 'Updated profile' })
  @ApiBadRequestResponse({
    description: 'A field is invalid; nothing is saved',
  })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Delete('me')
  @Roles(Role.USER)
  @ApiOperation({
    summary:
      'Deactivate my account; blocked while I have upcoming confirmed bookings (ACC-12)',
  })
  @ApiOkResponse({ description: 'Account deactivated and logged out' })
  @ApiConflictResponse({ description: 'User has upcoming confirmed bookings' })
  @ApiForbiddenResponse({
    description: 'Only registered users can deactivate themselves',
  })
  async deactivateMe(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.usersService.deactivateSelf(user.id);
    clearAuthCookies(res, getAuthConfig(this.config).cookieSecure);
    return result;
  }
}