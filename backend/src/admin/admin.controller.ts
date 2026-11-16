import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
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
import { AdminAccountsQueryDto } from './dto/admin-accounts-query.dto';
import { SuspendAccountDto } from './dto/suspend-account.dto';

@ApiTags('Administration')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Admins only' })
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('accounts')
  @ApiOperation({
    summary:
      'List all accounts: search by name/email, filter by role and status, 10 per page (ACC-14)',
  })
  @ApiOkResponse({
    description: '{ items, page, pageSize, total, totalPages }',
  })
  listAccounts(@Query() query: AdminAccountsQueryDto) {
    return this.adminService.listAccounts(query);
  }

  @Patch('accounts/:id/suspend')
  @ApiOperation({
    summary:
      'Suspend a user or moderator account; it can no longer log in (ACC-15, ACC-16)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Account id' })
  @ApiOkResponse({ description: 'Updated account' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiConflictResponse({ description: 'Already suspended or deactivated' })
  suspend(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: SuspendAccountDto,
  ) {
    return this.adminService.suspendAccount(admin, id, dto.reason);
  }

  @Patch('accounts/:id/reactivate')
  @ApiOperation({
    summary:
      'Reactivate a suspended user or moderator account (ACC-15, ACC-16)',
  })
  @ApiParam({ name: 'id', type: String, description: 'Account id' })
  @ApiOkResponse({ description: 'Updated account' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiConflictResponse({ description: 'Account is not suspended' })
  reactivate(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
  ) {
    return this.adminService.reactivateAccount(admin, id);
  }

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