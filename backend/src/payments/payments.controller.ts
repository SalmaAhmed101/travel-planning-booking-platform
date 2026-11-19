import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { CurrentUser, Public } from '../common/decorators';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/payment.dto';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // Static route declared BEFORE :id routes!
  @Post('webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Stripe webhook receiver (verifies stripe-signature using raw body) - PAY-01',
  })
  @ApiOkResponse({ description: 'Webhook verified and processed' })
  @ApiBadRequestResponse({ description: 'Invalid Stripe webhook signature' })
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string,
  ) {
    return this.paymentsService.handleStripeWebhook(req.rawBody, signature);
  }

  @Post()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Create a Stripe PaymentIntent for a PENDING_PAYMENT booking after policies are accepted - PAY-01, PAY-04',
  })
  @ApiCreatedResponse({
    description:
      'PaymentIntent created; returns clientSecret and payment details',
  })
  @ApiBadRequestResponse({
    description: 'Policies not accepted or invalid payload',
  })
  @ApiConflictResponse({
    description: 'Hold expired or booking already paid/closed',
  })
  createPayment(@CurrentUser() user: AuthUser, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(user, dto);
  }

  @Post(':id/retry')
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Retry a failed payment while the booking hold is still valid - PAY-01',
  })
  @ApiParam({ name: 'id', type: String, description: 'Payment ObjectId' })
  @ApiCreatedResponse({ description: 'New PaymentIntent created for retry' })
  @ApiNotFoundResponse({ description: 'Payment not found' })
  @ApiConflictResponse({
    description: 'Payment is not retryable or booking hold expired',
  })
  retryPayment(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.retryPayment(id, user);
  }

  @Get(':id')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Inspect payment status and details (owner or admin) - PAY-01',
  })
  @ApiParam({ name: 'id', type: String, description: 'Payment ObjectId' })
  @ApiOkResponse({ description: 'Payment details' })
  @ApiNotFoundResponse({ description: 'Payment not found' })
  getPayment(
    @Param('id', ParseObjectIdPipe) id: Types.ObjectId,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.getPaymentById(id, user);
  }
}
