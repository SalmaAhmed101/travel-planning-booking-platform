import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/get-user.decorator';
import { Role } from '../common/enums/role.enum';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AdminService } from './admin.service';
import { CreateModeratorDto } from './dto/create-moderator.dto';
import { AdminResetPasswordDto } from './dto/reset-password.dto';

@ApiTags('Administration')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Admins only' })
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Post('moderators')
  @ApiOperation({
    summary:
      'Create a hotel or airline moderator linked to one provider, with a temporary password (ACC-13)',
  })
  @ApiCreatedResponse({
    description: 'Moderator created; must change the password at first login',
  })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @ApiNotFoundResponse({ description: 'Hotel or airline not found' })
  @ApiConflictResponse({ description: 'Email already registered' })
  createModerator(
    @CurrentUser() admin: AuthUser,
    @Body() dto: CreateModeratorDto,
  ) {
    return this.adminService.createModerator(admin, dto);
  }

  @Post('users/:id/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Set a temporary password; the account must change it at next login (ACC-07a)',
  })
    @ApiParam({
    name: 'id',
    type: String,
    description: 'User or moderator account id',
  })
  @ApiOkResponse({ description: 'Temporary password set' })
  @ApiBadRequestResponse({
    description: 'Temporary password breaks the password rules',
  })
  @ApiNotFoundResponse({ description: 'Account not found' })
  resetPassword(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: AdminResetPasswordDto,
  ) {
    return this.adminService.resetPassword(admin, id, dto.temporaryPassword);
  }
}