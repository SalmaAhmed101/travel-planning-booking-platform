import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { BookingType, RefundStatus, Role } from '../common/enums';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { assertOwner } from '../common/utils/ownership.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { NotificationsService } from '../notifications/notifications.service';
import {
  Payment,
  PaymentDocument,
  PaymentStatus,
} from './schemas/payment.schema';
import { Refund, RefundDocument } from './schemas/refund.schema';
import { StripeService } from './stripe.service';

export interface CreateRefundParams {
  userId: string | Types.ObjectId;
  bookingId: string | Types.ObjectId;
  bookingType: BookingType;
  paymentId: string | Types.ObjectId;
  amount: number;
  refundPercentage: number;
  reason: string;
}

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @InjectModel(Refund.name)
    private readonly refundModel: Model<RefundDocument>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    private readonly stripeService: StripeService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // PAY-03: Issue a Stripe refund and record its status
  async createRefund(params: CreateRefundParams): Promise<RefundDocument> {
    const amount = Math.round(params.amount * 100) / 100;
    if (amount <= 0) {
      throw new BadRequestException('Refund amount must be greater than zero');
    }

    const bookingObjectId = new Types.ObjectId(String(params.bookingId));
    const paymentObjectId = new Types.ObjectId(String(params.paymentId));
    const userObjectId = new Types.ObjectId(String(params.userId));

    // Prevent duplicate refunds for the same booking
    const existing = await this.refundModel.findOne({
      bookingId: bookingObjectId,
      bookingType: params.bookingType,
      status: { $in: [RefundStatus.PENDING, RefundStatus.REFUNDED] },
    });
    if (existing) {
      throw new ConflictException(
        'A refund has already been initiated for this booking',
      );
    }

    const payment = await this.paymentModel.findById(paymentObjectId);
    if (!payment || payment.status !== PaymentStatus.SUCCEEDED) {
      throw new BadRequestException(
        'Cannot refund a payment that has not succeeded',
      );
    }

    const currency = (
      this.configService.get<string>('PLATFORM_CURRENCY') ||
      APP_CONSTANTS.PLATFORM_CURRENCY
    ).toUpperCase();

    const refund = await this.refundModel.create({
      userId: userObjectId,
      bookingId: bookingObjectId,
      bookingType: params.bookingType,
      paymentId: payment._id,
      stripePaymentIntentId: payment.stripePaymentIntentId,
      amount,
      currency,
      refundPercentage: params.refundPercentage,
      status: RefundStatus.PENDING,
      reason: params.reason,
    });

    try {
      const stripe = this.stripeService.getClient();
      const amountInMinorUnits = Math.round(amount * 100);

      const stripeRefund = await stripe.refunds.create({
        payment_intent: payment.stripePaymentIntentId,
        amount: amountInMinorUnits,
        reason: 'requested_by_customer',
        metadata: {
          refundId: String(refund._id),
          bookingId: String(bookingObjectId),
          bookingType: params.bookingType,
        },
      });

      refund.stripeRefundId = stripeRefund.id;
      if (stripeRefund.status === 'succeeded') {
        refund.status = RefundStatus.REFUNDED;
        refund.processedAt = new Date();
      } else if (stripeRefund.status === 'failed') {
        refund.status = RefundStatus.FAILED;
        refund.failureReason =
          stripeRefund.failure_reason ?? 'Stripe refund failed';
      } else {
        refund.status = RefundStatus.PENDING;
      }

      await refund.save();
    } catch (err: any) {
      this.logger.error(
        `Stripe refund failed for booking ${bookingObjectId}: ${err?.message}`,
      );
      refund.status = RefundStatus.FAILED;
      refund.failureReason = err?.message ?? 'Stripe refund failed';
      await refund.save();
    }

    try {
      await this.notificationsService.notify(
        String(userObjectId),
        'REFUND_STATUS_UPDATED',
        {
          refundId: String(refund._id),
          bookingId: String(bookingObjectId),
          bookingType: params.bookingType,
          amount: refund.amount,
          currency: refund.currency,
          status: refund.status,
        },
      );
    } catch (err: any) {
      this.logger.warn(`Refund notification failed: ${err?.message}`);
    }

    return refund;
  }

  // PAY-03: GET /api/refunds/:id
  async getRefundById(refundId: Types.ObjectId, user: AuthUser) {
    const refund = await this.refundModel.findById(refundId).lean();
    if (!refund) {
      throw new NotFoundException('Refund not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(refund.userId, user.id);
    }

    return refund;
  }

  // Sync refund status when Stripe emits refund.updated
  async syncFromStripeWebhook(
    stripeRefundId: string,
    stripeStatus: string | null,
    failureReason?: string | null,
  ): Promise<void> {
    const refund = await this.refundModel.findOne({ stripeRefundId });
    if (!refund) return;

    if (stripeStatus === 'succeeded') {
      refund.status = RefundStatus.REFUNDED;
      refund.processedAt = refund.processedAt ?? new Date();
      refund.failureReason = null;
    } else if (stripeStatus === 'failed' || stripeStatus === 'canceled') {
      refund.status = RefundStatus.FAILED;
      refund.failureReason = failureReason ?? `Stripe refund ${stripeStatus}`;
    } else {
      refund.status = RefundStatus.PENDING;
    }

    await refund.save();
  }
}
