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
import Stripe from 'stripe';
import { BookingStatus, BookingType, Role } from '../common/enums';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { assertOwner } from '../common/utils/ownership.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../bookings/schemas/hotel-booking.schema';
import {
  assertValidBookingTransition,
  generateBookingReference,
} from '../bookings/booking-state-machine';
import { FlightInventoryService } from '../flight-holds/flight-inventory.service';
import { HotelInventoryService } from '../hotel-holds/hotel-inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  Payment,
  PaymentDocument,
  PaymentStatus,
} from './schemas/payment.schema';
import { CreatePaymentDto } from './dto/payment.dto';
import { StripeService } from './stripe.service';
import { RefundsService } from './refunds.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    private readonly stripeService: StripeService,
    private readonly refundsService: RefundsService,
    private readonly flightInventoryService: FlightInventoryService,
    private readonly hotelInventoryService: HotelInventoryService,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
  ) {}

  private getPlatformCurrency(): string {
    return (
      this.configService.get<string>('PLATFORM_CURRENCY') ||
      APP_CONSTANTS.PLATFORM_CURRENCY
    ).toUpperCase();
  }

  private async loadBooking(
    bookingType: BookingType,
    bookingId: string | Types.ObjectId,
  ): Promise<FlightBookingDocument | HotelBookingDocument> {
    const id = new Types.ObjectId(String(bookingId));
    const booking =
      bookingType === BookingType.FLIGHT
        ? await this.flightBookingModel.findById(id)
        : await this.hotelBookingModel.findById(id);

    if (!booking) {
      throw new NotFoundException(`${bookingType} booking not found`);
    }
    return booking;
  }

  private assertPayableBooking(
    booking: FlightBookingDocument | HotelBookingDocument,
    userId: string,
  ): void {
    assertOwner(booking.userId, userId);

    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new ConflictException(
        `Booking cannot be paid because its status is ${booking.status}`,
      );
    }

    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) {
      throw new ConflictException(
        'The booking hold has expired. Please start a new booking.',
      );
    }

    // PAY-02: Provider policies must be accepted before payment
    if (!booking.policiesAccepted || !booking.policiesAcceptedAt) {
      throw new BadRequestException(
        'You must review and accept the provider policies before proceeding to payment',
      );
    }

    if (!Number.isFinite(booking.totalAmount) || booking.totalAmount <= 0) {
      throw new BadRequestException(
        'Booking total amount must be greater than zero',
      );
    }
  }

  // PAY-01 + PAY-04: POST /api/payments
  async createPayment(user: AuthUser, dto: CreatePaymentDto) {
    const booking = await this.loadBooking(dto.bookingType, dto.bookingId);
    this.assertPayableBooking(booking, user.id);

    const stripe = this.stripeService.getClient();
    const currency = this.getPlatformCurrency();
    const amount = Math.round(booking.totalAmount * 100) / 100;
    const amountInMinorUnits = Math.round(amount * 100);

    // Check if an existing payment exists for this booking
    const existing = await this.paymentModel.findOne({
      bookingId: booking._id,
      bookingType: dto.bookingType,
    });

    if (existing) {
      if (existing.status === PaymentStatus.SUCCEEDED) {
        throw new ConflictException('This booking has already been paid');
      }
      if (existing.status === PaymentStatus.PENDING) {
        const existingIntent = await stripe.paymentIntents.retrieve(
          existing.stripePaymentIntentId,
        );
        return {
          paymentId: String(existing._id),
          bookingId: String(booking._id),
          bookingType: dto.bookingType,
          amount: existing.amount,
          currency: existing.currency,
          status: existing.status,
          stripePaymentIntentId: existing.stripePaymentIntentId,
          clientSecret: existingIntent.client_secret,
        };
      }
    }

    const intent = await stripe.paymentIntents.create({
      amount: amountInMinorUnits,
      currency: currency.toLowerCase(),
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: 'never',
      },
      metadata: {
        bookingId: String(booking._id),
        bookingType: dto.bookingType,
        userId: user.id,
      },
    });

    const payment = await this.paymentModel.create({
      userId: new Types.ObjectId(user.id),
      bookingId: booking._id,
      bookingType: dto.bookingType,
      amount,
      amountInMinorUnits,
      currency,
      stripePaymentIntentId: intent.id,
      status: PaymentStatus.PENDING,
      attempts: 1,
    });

    booking.paymentId = payment._id as Types.ObjectId;
    booking.currency = currency;
    await booking.save();

    return {
      paymentId: String(payment._id),
      bookingId: String(booking._id),
      bookingType: dto.bookingType,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      stripePaymentIntentId: payment.stripePaymentIntentId,
      clientSecret: intent.client_secret,
    };
  }

  // PAY-01: POST /api/payments/:id/retry
  async retryPayment(paymentId: Types.ObjectId, user: AuthUser) {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    assertOwner(payment.userId, user.id);

    if (payment.status === PaymentStatus.SUCCEEDED) {
      throw new ConflictException('Payment has already succeeded');
    }
    if (payment.status === PaymentStatus.PENDING) {
      throw new ConflictException(
        'Payment is still pending. Complete or cancel it before retrying.',
      );
    }

    const booking = await this.loadBooking(
      payment.bookingType,
      payment.bookingId,
    );
    this.assertPayableBooking(booking, user.id);

    const stripe = this.stripeService.getClient();
    const currency = this.getPlatformCurrency();
    const amount = Math.round(booking.totalAmount * 100) / 100;
    const amountInMinorUnits = Math.round(amount * 100);

    const intent = await stripe.paymentIntents.create({
      amount: amountInMinorUnits,
      currency: currency.toLowerCase(),
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: 'never',
      },
      metadata: {
        bookingId: String(booking._id),
        bookingType: payment.bookingType,
        userId: user.id,
        retryOfPaymentId: String(payment._id),
      },
    });

    payment.stripePaymentIntentId = intent.id;
    payment.status = PaymentStatus.PENDING;
    payment.amount = amount;
    payment.amountInMinorUnits = amountInMinorUnits;
    payment.currency = currency;
    payment.attempts += 1;
    payment.failureReason = null;
    await payment.save();

    return {
      paymentId: String(payment._id),
      bookingId: String(booking._id),
      bookingType: payment.bookingType,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      attempts: payment.attempts,
      stripePaymentIntentId: payment.stripePaymentIntentId,
      clientSecret: intent.client_secret,
    };
  }

  // PAY-01: GET /api/payments/:id
  async getPaymentById(paymentId: Types.ObjectId, user: AuthUser) {
    const payment = await this.paymentModel.findById(paymentId).lean();
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(payment.userId, user.id);
    }

    return payment;
  }

  // PAY-01 + FLT-23 + HTL-17: POST /api/payments/webhook
  async handleStripeWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<{ received: boolean; eventType: string }> {
    if (!rawBody || !signature) {
      throw new BadRequestException(
        'Missing raw request body or stripe-signature header',
      );
    }

    const stripe = this.stripeService.getClient();
    const webhookSecret = this.stripeService.getWebhookSecret();

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err: any) {
      throw new BadRequestException(
        `Webhook signature verification failed: ${err?.message}`,
      );
    }

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.onPaymentIntentSucceeded(
          event.data.object as Stripe.PaymentIntent,
        );
        break;

      case 'payment_intent.payment_failed':
        await this.onPaymentIntentFailed(
          event.data.object as Stripe.PaymentIntent,
        );
        break;

      case 'payment_intent.canceled':
        await this.onPaymentIntentCanceled(
          event.data.object as Stripe.PaymentIntent,
        );
        break;

      case 'refund.updated': {
        const refundObj = event.data.object as Stripe.Refund;
        await this.refundsService.syncFromStripeWebhook(
          refundObj.id,
          refundObj.status ?? null,
          refundObj.failure_reason ?? null,
        );
        break;
      }

      default:
        this.logger.debug(`Unhandled Stripe webhook event: ${event.type}`);
    }

    return { received: true, eventType: event.type };
  }

  // PAY-01: When a booking hold expires, cancel any pending Stripe PaymentIntent
  async cancelPendingPaymentForBooking(
    bookingId: string | Types.ObjectId,
    bookingType: BookingType,
  ): Promise<void> {
    const payment = await this.paymentModel.findOne({
      bookingId: new Types.ObjectId(String(bookingId)),
      bookingType,
      status: PaymentStatus.PENDING,
    });
    if (!payment) return;

    try {
      const stripe = this.stripeService.getClient();
      await stripe.paymentIntents.cancel(payment.stripePaymentIntentId);
    } catch (err: any) {
      this.logger.warn(
        `Could not cancel Stripe PaymentIntent ${payment.stripePaymentIntentId}: ${err?.message}`,
      );
    }

    payment.status = PaymentStatus.CANCELED;
    payment.failureReason = 'Booking hold expired';
    await payment.save();
  }

  private async onPaymentIntentSucceeded(
    intent: Stripe.PaymentIntent,
  ): Promise<void> {
    const payment = await this.paymentModel.findOne({
      stripePaymentIntentId: intent.id,
    });
    if (!payment) {
      this.logger.warn(
        `Received payment_intent.succeeded for unknown PaymentIntent ${intent.id}`,
      );
      return;
    }

    // Idempotent: if already confirmed, ignore duplicate webhook delivery
    if (payment.status === PaymentStatus.SUCCEEDED) {
      return;
    }

    const latestCharge =
      typeof intent.latest_charge === 'string'
        ? intent.latest_charge
        : (intent.latest_charge?.id ?? null);

    payment.status = PaymentStatus.SUCCEEDED;
    payment.stripeChargeId = latestCharge;
    payment.paidAt = new Date();
    payment.failureReason = null;
    await payment.save();

    const booking = await this.loadBooking(
      payment.bookingType,
      payment.bookingId,
    );

    // Edge case: hold expired or booking was cancelled while payment was settling -> auto-refund
    if (
      booking.status !== BookingStatus.PENDING_PAYMENT ||
      (booking.holdExpiresAt && booking.holdExpiresAt <= new Date())
    ) {
      this.logger.warn(
        `Payment ${payment._id} succeeded after booking ${booking._id} expired/closed; issuing automatic refund`,
      );
      if (booking.status === BookingStatus.PENDING_PAYMENT) {
        booking.status = BookingStatus.EXPIRED;
        booking.expiredAt = new Date();
        await booking.save();
      }
      await this.refundsService.createRefund({
        userId: payment.userId,
        bookingId: booking._id as Types.ObjectId,
        bookingType: payment.bookingType,
        paymentId: payment._id as Types.ObjectId,
        amount: payment.amount,
        refundPercentage: 100,
        reason: 'Booking hold expired before payment confirmation',
      });
      return;
    }

    // Commit inventory hold with Member 3 (Flights) or Member 4 (Hotels)
    try {
      const holdId = booking.holdId ?? String(booking._id);
      if (payment.bookingType === BookingType.FLIGHT) {
        const flightBooking = booking as FlightBookingDocument;
        await this.flightInventoryService.commitHold({
          holdId,
          bookingId: String(flightBooking._id),
          flightId: String(flightBooking.flightId),
        });
      } else {
        await this.hotelInventoryService.commitHold(holdId);
      }
    } catch (err: any) {
      // Hold could not be committed (e.g., expired right before commit) -> release & auto-refund
      this.logger.error(
        `Inventory commitHold failed for booking ${booking._id}: ${err?.message}`,
      );
      if (payment.bookingType === BookingType.HOTEL) {
        await this.hotelInventoryService.release(
          booking.holdId ?? String(booking._id),
        );
      } else {
        await this.flightInventoryService.releaseHold(
          booking.holdId ?? String(booking._id),
        );
      }
      booking.status = BookingStatus.EXPIRED;
      booking.expiredAt = new Date();
      await booking.save();

      await this.refundsService.createRefund({
        userId: payment.userId,
        bookingId: booking._id as Types.ObjectId,
        bookingType: payment.bookingType,
        paymentId: payment._id as Types.ObjectId,
        amount: payment.amount,
        refundPercentage: 100,
        reason: 'Inventory hold expired during confirmation',
      });
      return;
    }

    // Transition PENDING_PAYMENT -> CONFIRMED (FLT-23 / HTL-17 / GEN-11)
    assertValidBookingTransition(booking.status, BookingStatus.CONFIRMED);
    const refPrefix =
      payment.bookingType === BookingType.FLIGHT ? 'FLT' : 'HTL';
    booking.status = BookingStatus.CONFIRMED;
    booking.confirmedAt = new Date();
    booking.bookingReference =
      booking.bookingReference || generateBookingReference(refPrefix);
    booking.paymentId = payment._id as Types.ObjectId;
    await booking.save();

    try {
      await this.notificationsService.notify(
        String(booking.userId),
        'BOOKING_CONFIRMED',
        {
          bookingId: String(booking._id),
          bookingType: payment.bookingType,
          bookingReference: booking.bookingReference,
          amount: payment.amount,
          currency: payment.currency,
        },
      );
    } catch (err: any) {
      this.logger.warn(`Confirmation notification failed: ${err?.message}`);
    }
  }

  private async onPaymentIntentFailed(
    intent: Stripe.PaymentIntent,
  ): Promise<void> {
    const payment = await this.paymentModel.findOne({
      stripePaymentIntentId: intent.id,
    });
    if (!payment || payment.status === PaymentStatus.SUCCEEDED) return;

    payment.status = PaymentStatus.FAILED;
    payment.failureReason =
      intent.last_payment_error?.message ?? 'Payment failed';
    await payment.save();

    try {
      await this.notificationsService.notify(
        String(payment.userId),
        'PAYMENT_FAILED',
        {
          paymentId: String(payment._id),
          bookingId: String(payment.bookingId),
          bookingType: payment.bookingType,
          reason: payment.failureReason,
        },
      );
    } catch (err: any) {
      this.logger.warn(`Payment failure notification failed: ${err?.message}`);
    }
  }

  private async onPaymentIntentCanceled(
    intent: Stripe.PaymentIntent,
  ): Promise<void> {
    const payment = await this.paymentModel.findOne({
      stripePaymentIntentId: intent.id,
    });
    if (!payment || payment.status === PaymentStatus.SUCCEEDED) return;

    payment.status = PaymentStatus.CANCELED;
    payment.failureReason = 'PaymentIntent canceled';
    await payment.save();
  }
}
