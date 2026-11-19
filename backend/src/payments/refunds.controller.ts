import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentUser } from '../common/decorators';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { RefundsService } from './refunds.service';

@ApiTags('Refunds')
@Controller('refunds')
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get(':id')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Inspect refund status and calculation details (owner or admin) - PAY-03',
  })
  @ApiParam({ name: 'id', type: String, description: 'Refund ObjectId' })
  @ApiOkResponse({ description: 'Refund details' })
  @ApiNotFoundResponse({ description: 'Refund not found' })
  getRefund(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.refundsService.getRefundById(id, user);
  }
}
