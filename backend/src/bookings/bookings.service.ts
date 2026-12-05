import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OnEvent } from '@nestjs/event-emitter';
import { Model, Types } from 'mongoose';
import {
  BookingStatus,
  BookingType,
  ProviderType,
  Role,
} from '../common/enums';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { assertOwner } from '../common/utils/ownership.util';
import { paginate } from '../common/utils/paginate.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { PoliciesService } from '../policies/policies.service';
import { PaymentsService } from '../payments/payments.service';
import { RefundsService } from '../payments/refunds.service';
import { FlightInventoryService } from '../flight-holds/flight-inventory.service';
import { HotelInventoryService } from '../hotel-holds/hotel-inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  FlightBooking,
  FlightBookingDocument,
} from './schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from './schemas/hotel-booking.schema';
import { assertValidBookingTransition } from './booking-state-machine';
import { buildFlightETicketPdf } from './e-ticket.util';
import { BookingTimeFilter, UserBookingsQueryDto } from './dto/booking.dto';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    private readonly policiesService: PoliciesService,
    private readonly paymentsService: PaymentsService,
    private readonly refundsService: RefundsService,
    private readonly flightInventoryService: FlightInventoryService,
    private readonly hotelInventoryService: HotelInventoryService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // =========================================================================
  // CROSS-MODULE CONTRACTS (Called by M2, M6, M7 — DO NOT RENAME)
  // =========================================================================

  // ACC-12 (called by M2 UsersService.deactivateSelf)
  async hasUpcomingConfirmed(userId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId)) return false;
    const userObjectId = new Types.ObjectId(userId);
    const now = new Date();

    const [flightExists, hotelExists] = await Promise.all([
      this.flightBookingModel.exists({
        userId: userObjectId,
        status: BookingStatus.CONFIRMED,
        departureTime: { $gt: now },
      }),
      this.hotelBookingModel.exists({
        userId: userObjectId,
        status: BookingStatus.CONFIRMED,
        checkOutDate: { $gt: now },
      }),
    ]);

    return Boolean(flightExists || hotelExists);
  }

  // HTL-23 (called by M7 ReviewsService before allowing a hotel review)
  async isCompletedReservation(
    userId: string,
    bookingId: string,
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(bookingId)) {
      return false;
    }

    const exists = await this.hotelBookingModel.exists({
      _id: new Types.ObjectId(bookingId),
      userId: new Types.ObjectId(userId),
      status: BookingStatus.COMPLETED,
    });
    return Boolean(exists);
  }

  // ACC-17 (called by M2 AdminService.listBookings)
  async findForAdmin(query: any): Promise<any> {
    const page = Math.max(1, Number(query?.page) || 1);
    const pageSize = Math.max(
      1,
      Number(query?.pageSize) || APP_CONSTANTS.PAGE_SIZE,
    );
    const type: BookingType | undefined = query?.type;
    const status: BookingStatus | undefined = query?.status;
    const from: Date | undefined = query?.from
      ? new Date(query.from)
      : undefined;
    const to: Date | undefined = query?.to ? new Date(query.to) : undefined;

    const flightFilter: Record<string, any> = {};
    const hotelFilter: Record<string, any> = {};

    if (status) {
      flightFilter.status = status;
      hotelFilter.status = status;
    }
    if (from || to) {
      const range: Record<string, Date> = {};
      if (from) range.$gte = from;
      if (to) range.$lte = to;
      flightFilter.departureTime = range;
      hotelFilter.checkInDate = range;
    }

    if (type === BookingType.FLIGHT) {
      const [docs, total] = await Promise.all([
        this.flightBookingModel
          .find(flightFilter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        this.flightBookingModel.countDocuments(flightFilter),
      ]);
      const items = docs.map((d) => ({
        ...d,
        bookingType: BookingType.FLIGHT,
      }));
      return paginate(items, total, page, pageSize);
    }

    if (type === BookingType.HOTEL) {
      const [docs, total] = await Promise.all([
        this.hotelBookingModel
          .find(hotelFilter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        this.hotelBookingModel.countDocuments(hotelFilter),
      ]);
      const items = docs.map((d) => ({ ...d, bookingType: BookingType.HOTEL }));
      return paginate(items, total, page, pageSize);
    }

    const [flights, hotels, flightTotal, hotelTotal] = await Promise.all([
      this.flightBookingModel
        .find(flightFilter)
        .sort({ createdAt: -1 })
        .limit(page * pageSize)
        .lean(),
      this.hotelBookingModel
        .find(hotelFilter)
        .sort({ createdAt: -1 })
        .limit(page * pageSize)
        .lean(),
      this.flightBookingModel.countDocuments(flightFilter),
      this.hotelBookingModel.countDocuments(hotelFilter),
    ]);

    const merged = [
      ...flights.map((d) => ({ ...d, bookingType: BookingType.FLIGHT })),
      ...hotels.map((d) => ({ ...d, bookingType: BookingType.HOTEL })),
    ].sort((a: any, b: any) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });

    const slice = merged.slice((page - 1) * pageSize, page * pageSize);
    return paginate(slice, flightTotal + hotelTotal, page, pageSize);
  }

  // Used by M6/M7 to fetch a user's bookings
  async findForUser(userId: string, query: any = {}): Promise<any> {
    if (!Types.ObjectId.isValid(userId)) {
      return paginate([], 0, 1, APP_CONSTANTS.PAGE_SIZE);
    }
    const page = Math.max(1, Number(query?.page) || 1);
    const pageSize = Math.max(
      1,
      Number(query?.pageSize) || APP_CONSTANTS.PAGE_SIZE,
    );
    const userObjectId = new Types.ObjectId(userId);
    const statusFilter = query?.status ? { status: query.status } : {};

    if (query?.type === BookingType.FLIGHT) {
      const filter = { userId: userObjectId, ...statusFilter };
      const [docs, total] = await Promise.all([
        this.flightBookingModel
          .find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        this.flightBookingModel.countDocuments(filter),
      ]);
      return paginate(
        docs.map((d) => ({ ...d, bookingType: BookingType.FLIGHT })),
        total,
        page,
        pageSize,
      );
    }

    if (query?.type === BookingType.HOTEL) {
      const filter = { userId: userObjectId, ...statusFilter };
      const [docs, total] = await Promise.all([
        this.hotelBookingModel
          .find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        this.hotelBookingModel.countDocuments(filter),
      ]);
      return paginate(
        docs.map((d) => ({ ...d, bookingType: BookingType.HOTEL })),
        total,
        page,
        pageSize,
      );
    }

    const baseFilter = { userId: userObjectId, ...statusFilter };
    const [flights, hotels, flightTotal, hotelTotal] = await Promise.all([
      this.flightBookingModel
        .find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(page * pageSize)
        .lean(),
      this.hotelBookingModel
        .find(baseFilter)
        .sort({ createdAt: -1 })
        .limit(page * pageSize)
        .lean(),
      this.flightBookingModel.countDocuments(baseFilter),
      this.hotelBookingModel.countDocuments(baseFilter),
    ]);

    const merged = [
      ...flights.map((d) => ({ ...d, bookingType: BookingType.FLIGHT })),
      ...hotels.map((d) => ({ ...d, bookingType: BookingType.HOTEL })),
    ].sort((a: any, b: any) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });

    const slice = merged.slice((page - 1) * pageSize, page * pageSize);
    return paginate(slice, flightTotal + hotelTotal, page, pageSize);
  }

  // ACC-15 (called by M2 AdminService.setProviderActive to notify affected bookers)
  async findUserIdsWithConfirmedBookings(
    providerType: 'airline' | 'hotel',
    providerId: string,
  ): Promise<string[]> {
    if (!Types.ObjectId.isValid(providerId)) return [];
    const providerObjectId = new Types.ObjectId(providerId);

    const ids: Types.ObjectId[] =
      providerType === 'airline'
        ? await this.flightBookingModel.distinct('userId', {
            airlineId: providerObjectId,
            status: BookingStatus.CONFIRMED,
          })
        : await this.hotelBookingModel.distinct('userId', {
            hotelId: providerObjectId,
            status: BookingStatus.CONFIRMED,
          });

    return ids.map((id) => String(id));
  }

  // =========================================================================
  // FLIGHT BOOKING ENDPOINTS (FLT-23, FLT-25, FLT-26)
  // =========================================================================

  async listMyFlightBookings(userId: string, query: UserBookingsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? APP_CONSTANTS.PAGE_SIZE;
    const now = new Date();

    const filter: Record<string, any> = {
      userId: new Types.ObjectId(userId),
    };

    if (query.status) {
      filter.status = query.status;
    } else if (query.filter === BookingTimeFilter.UPCOMING) {
      filter.$or = [
        { status: BookingStatus.CONFIRMED, departureTime: { $gte: now } },
        { status: BookingStatus.PENDING_PAYMENT },
      ];
    } else if (query.filter === BookingTimeFilter.PAST) {
      filter.$or = [
        { status: BookingStatus.COMPLETED },
        { status: BookingStatus.CONFIRMED, departureTime: { $lt: now } },
      ];
    } else if (query.filter === BookingTimeFilter.CANCELLED) {
      filter.status = { $in: [BookingStatus.CANCELLED, BookingStatus.EXPIRED] };
    }

    const [items, total] = await Promise.all([
      this.flightBookingModel
        .find(filter)
        .sort({ departureTime: -1, createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.flightBookingModel.countDocuments(filter),
    ]);

    return paginate(items, total, page, pageSize);
  }

  async getFlightBookingById(bookingId: Types.ObjectId, user: AuthUser) {
    const booking = await this.flightBookingModel
      .findById(bookingId)
      .populate('refundId')
      .lean();
    if (!booking) {
      throw new NotFoundException('Flight booking not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    return booking;
  }

  // FLT-26: Preview tier-based refund before user confirms cancellation
  async getFlightRefundPreview(bookingId: Types.ObjectId, user: AuthUser) {
    const booking = await this.flightBookingModel.findById(bookingId).lean();
    if (!booking) {
      throw new NotFoundException('Flight booking not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    const now = new Date();
    const daysRemaining = Math.max(
      0,
      (new Date(booking.departureTime).getTime() - now.getTime()) / MS_PER_DAY,
    );

    if (booking.status !== BookingStatus.CONFIRMED) {
      return {
        bookingId: String(booking._id),
        bookingType: BookingType.FLIGHT,
        canCancel: false,
        reason: `Only confirmed bookings can be cancelled (current status: ${booking.status})`,
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        daysRemaining: Math.round(daysRemaining * 100) / 100,
        refundPercentage: 0,
        refundAmount: 0,
        matchedTier: null,
      };
    }

    if (new Date(booking.departureTime) <= now) {
      return {
        bookingId: String(booking._id),
        bookingType: BookingType.FLIGHT,
        canCancel: false,
        reason: 'Cancellation is blocked after departure time has passed',
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        daysRemaining: 0,
        refundPercentage: 0,
        refundAmount: 0,
        matchedTier: null,
      };
    }

    const tiers =
      booking.acceptedPolicySnapshot?.cancellationTiers ??
      (
        await this.policiesService.getFor(
          ProviderType.AIRLINE,
          String(booking.airlineId),
        )
      ).cancellationTiers ??
      [];

    const evaluation = this.policiesService.evaluateRefundTier(
      tiers,
      daysRemaining,
      booking.totalAmount,
    );

    return {
      bookingId: String(booking._id),
      bookingType: BookingType.FLIGHT,
      canCancel: true,
      reason: null,
      totalAmount: booking.totalAmount,
      currency: booking.currency,
      daysRemaining: Math.round(daysRemaining * 100) / 100,
      refundPercentage: evaluation.refundPercentage,
      refundAmount: evaluation.refundAmount,
      matchedTier: evaluation.matchedTier,
    };
  }

  // FLT-26: Cancel flight booking with tier-based refund
  async cancelFlightBooking(
    bookingId: Types.ObjectId,
    user: AuthUser,
    reason?: string,
  ) {
    const booking = await this.flightBookingModel.findById(bookingId);
    if (!booking) {
      throw new NotFoundException('Flight booking not found');
    }

    assertOwner(booking.userId, user.id);
    assertValidBookingTransition(booking.status, BookingStatus.CANCELLED);

    const now = new Date();
    if (booking.departureTime <= now) {
      throw new ConflictException(
        'Cannot cancel a flight booking after its departure time has passed',
      );
    }

    const previousStatus = booking.status;

    const updated = await this.flightBookingModel.findOneAndUpdate(
      { _id: booking._id, status: previousStatus },
      {
        $set: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledBy: 'USER',
          cancellationReason: reason ?? 'Cancelled by user',
        },
      },
      { new: true },
    );

    if (!updated) {
      throw new ConflictException('Flight booking was already modified');
    }

    const holdId = updated.holdId ?? String(updated._id);

    if (previousStatus === BookingStatus.PENDING_PAYMENT) {
      await this.flightInventoryService.releaseHold(holdId);
      await this.safeNotify(user.id, 'FLIGHT_BOOKING_CANCELLED', {
        bookingId: String(updated._id),
        refundAmount: 0,
        refundPercentage: 0,
      });
      return {
        booking: updated.toObject(),
        daysBeforeDeparture: Math.max(
          0,
          (updated.departureTime.getTime() - now.getTime()) / MS_PER_DAY,
        ),
        refundPercentage: 0,
        refundAmount: 0,
        refund: null,
      };
    }

    await this.flightInventoryService.releaseBooked(String(updated._id));

    const daysLeft = Math.max(
      0,
      (updated.departureTime.getTime() - now.getTime()) / MS_PER_DAY,
    );

    const tiers =
      updated.acceptedPolicySnapshot?.cancellationTiers ??
      (
        await this.policiesService.getFor(
          ProviderType.AIRLINE,
          String(updated.airlineId),
        )
      ).cancellationTiers ??
      [];

    const evaluation = this.policiesService.evaluateRefundTier(
      tiers,
      daysLeft,
      updated.totalAmount,
    );

    let refund: any = null;
    if (evaluation.refundAmount > 0 && updated.paymentId) {
      const refundDoc = await this.refundsService.createRefund({
        userId: updated.userId,
        bookingId: updated._id as Types.ObjectId,
        bookingType: BookingType.FLIGHT,
        paymentId: updated.paymentId,
        amount: evaluation.refundAmount,
        refundPercentage: evaluation.refundPercentage,
        reason: reason ?? 'User cancelled flight booking',
      });
      updated.refundId = refundDoc._id as Types.ObjectId;
      await updated.save();
      refund = refundDoc.toObject();
    }

    await this.safeNotify(user.id, 'FLIGHT_BOOKING_CANCELLED', {
      bookingId: String(updated._id),
      bookingReference: updated.bookingReference,
      refundAmount: evaluation.refundAmount,
      refundPercentage: evaluation.refundPercentage,
      refundId: refund ? String(refund._id) : null,
    });

    return {
      booking: updated.toObject(),
      daysBeforeDeparture: Math.round(daysLeft * 100) / 100,
      refundPercentage: evaluation.refundPercentage,
      refundAmount: evaluation.refundAmount,
      refund,
    };
  }

  // FLT-23: Generate downloadable e-ticket PDF
  async generateETicket(
    bookingId: Types.ObjectId,
    user: AuthUser,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const booking = await this.flightBookingModel.findById(bookingId).lean();
    if (!booking) {
      throw new NotFoundException('Flight booking not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.COMPLETED
    ) {
      throw new ConflictException(
        `E-ticket is only available for confirmed or completed bookings (current status: ${booking.status})`,
      );
    }

    const buffer = await buildFlightETicketPdf(booking);
    const ref = booking.bookingReference || String(booking._id);
    return {
      buffer,
      filename: `e-ticket-${ref}.pdf`,
    };
  }

  // =========================================================================
  // HOTEL BOOKING ENDPOINTS (HTL-20, HTL-21)
  // =========================================================================

  async listMyHotelBookings(userId: string, query: UserBookingsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? APP_CONSTANTS.PAGE_SIZE;
    const now = new Date();

    const filter: Record<string, any> = {
      userId: new Types.ObjectId(userId),
    };

    if (query.status) {
      filter.status = query.status;
    } else if (query.filter === BookingTimeFilter.UPCOMING) {
      filter.$or = [
        { status: BookingStatus.CONFIRMED, checkOutDate: { $gte: now } },
        { status: BookingStatus.PENDING_PAYMENT },
      ];
    } else if (query.filter === BookingTimeFilter.PAST) {
      filter.$or = [
        { status: BookingStatus.COMPLETED },
        { status: BookingStatus.CONFIRMED, checkOutDate: { $lt: now } },
      ];
    } else if (query.filter === BookingTimeFilter.CANCELLED) {
      filter.status = { $in: [BookingStatus.CANCELLED, BookingStatus.EXPIRED] };
    }

    const [items, total] = await Promise.all([
      this.hotelBookingModel
        .find(filter)
        .sort({ checkInDate: -1, createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.hotelBookingModel.countDocuments(filter),
    ]);

    return paginate(items, total, page, pageSize);
  }

  async getHotelBookingById(bookingId: Types.ObjectId, user: AuthUser) {
    const booking = await this.hotelBookingModel
      .findById(bookingId)
      .populate('refundId')
      .lean();
    if (!booking) {
      throw new NotFoundException('Hotel reservation not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    return booking;
  }

  // HTL-21: Preview tier-based refund before user confirms cancellation
  async getHotelRefundPreview(bookingId: Types.ObjectId, user: AuthUser) {
    const booking = await this.hotelBookingModel.findById(bookingId).lean();
    if (!booking) {
      throw new NotFoundException('Hotel reservation not found');
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    const now = new Date();
    const daysRemaining = Math.max(
      0,
      (new Date(booking.checkInDate).getTime() - now.getTime()) / MS_PER_DAY,
    );

    if (booking.status !== BookingStatus.CONFIRMED) {
      return {
        bookingId: String(booking._id),
        bookingType: BookingType.HOTEL,
        canCancel: false,
        reason: `Only confirmed reservations can be cancelled (current status: ${booking.status})`,
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        daysRemaining: Math.round(daysRemaining * 100) / 100,
        refundPercentage: 0,
        refundAmount: 0,
        matchedTier: null,
      };
    }

    if (new Date(booking.checkInDate) <= now) {
      return {
        bookingId: String(booking._id),
        bookingType: BookingType.HOTEL,
        canCancel: false,
        reason: 'Cancellation is blocked on or after the check-in date',
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        daysRemaining: 0,
        refundPercentage: 0,
        refundAmount: 0,
        matchedTier: null,
      };
    }

    const tiers =
      booking.acceptedPolicySnapshot?.cancellationTiers ??
      (
        await this.policiesService.getFor(
          ProviderType.HOTEL,
          String(booking.hotelId),
        )
      ).cancellationTiers ??
      [];

    const evaluation = this.policiesService.evaluateRefundTier(
      tiers,
      daysRemaining,
      booking.totalAmount,
    );

    return {
      bookingId: String(booking._id),
      bookingType: BookingType.HOTEL,
      canCancel: true,
      reason: null,
      totalAmount: booking.totalAmount,
      currency: booking.currency,
      daysRemaining: Math.round(daysRemaining * 100) / 100,
      refundPercentage: evaluation.refundPercentage,
      refundAmount: evaluation.refundAmount,
      matchedTier: evaluation.matchedTier,
    };
  }

  // HTL-21: Cancel hotel reservation with tier-based refund
  async cancelHotelBooking(
    bookingId: Types.ObjectId,
    user: AuthUser,
    reason?: string,
  ) {
    const booking = await this.hotelBookingModel.findById(bookingId);
    if (!booking) {
      throw new NotFoundException('Hotel reservation not found');
    }

    assertOwner(booking.userId, user.id);
    assertValidBookingTransition(booking.status, BookingStatus.CANCELLED);

    const now = new Date();
    if (booking.checkInDate <= now) {
      throw new ConflictException(
        'Cannot cancel a hotel reservation on or after its check-in date',
      );
    }

    const previousStatus = booking.status;

    const updated = await this.hotelBookingModel.findOneAndUpdate(
      { _id: booking._id, status: previousStatus },
      {
        $set: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledBy: 'USER',
          cancellationReason: reason ?? 'Cancelled by user',
        },
      },
      { new: true },
    );

    if (!updated) {
      throw new ConflictException('Hotel reservation was already modified');
    }

    const holdId = updated.holdId ?? String(updated._id);
    await this.hotelInventoryService.release(holdId);

    if (previousStatus === BookingStatus.PENDING_PAYMENT) {
      await this.safeNotify(user.id, 'HOTEL_BOOKING_CANCELLED', {
        bookingId: String(updated._id),
        refundAmount: 0,
        refundPercentage: 0,
      });
      return {
        booking: updated.toObject(),
        daysBeforeCheckIn: Math.max(
          0,
          (updated.checkInDate.getTime() - now.getTime()) / MS_PER_DAY,
        ),
        refundPercentage: 0,
        refundAmount: 0,
        refund: null,
      };
    }

    const daysLeft = Math.max(
      0,
      (updated.checkInDate.getTime() - now.getTime()) / MS_PER_DAY,
    );

    const tiers =
      updated.acceptedPolicySnapshot?.cancellationTiers ??
      (
        await this.policiesService.getFor(
          ProviderType.HOTEL,
          String(updated.hotelId),
        )
      ).cancellationTiers ??
      [];

    const evaluation = this.policiesService.evaluateRefundTier(
      tiers,
      daysLeft,
      updated.totalAmount,
    );

    let refund: any = null;
    if (evaluation.refundAmount > 0 && updated.paymentId) {
      const refundDoc = await this.refundsService.createRefund({
        userId: updated.userId,
        bookingId: updated._id as Types.ObjectId,
        bookingType: BookingType.HOTEL,
        paymentId: updated.paymentId,
        amount: evaluation.refundAmount,
        refundPercentage: evaluation.refundPercentage,
        reason: reason ?? 'User cancelled hotel reservation',
      });
      updated.refundId = refundDoc._id as Types.ObjectId;
      await updated.save();
      refund = refundDoc.toObject();
    }

    await this.safeNotify(user.id, 'HOTEL_BOOKING_CANCELLED', {
      bookingId: String(updated._id),
      bookingReference: updated.bookingReference,
      refundAmount: evaluation.refundAmount,
      refundPercentage: evaluation.refundPercentage,
      refundId: refund ? String(refund._id) : null,
    });

    return {
      booking: updated.toObject(),
      daysBeforeCheckIn: Math.round(daysLeft * 100) / 100,
      refundPercentage: evaluation.refundPercentage,
      refundAmount: evaluation.refundAmount,
      refund,
    };
  }

  // =========================================================================
  // POLICY DISPLAY & ACCEPTANCE (PAY-02)
  // =========================================================================

  private parseRouteBookingType(rawType: string): BookingType {
    const normalized = rawType.toLowerCase();
    if (normalized === 'flight') return BookingType.FLIGHT;
    if (normalized === 'hotel') return BookingType.HOTEL;
    throw new BadRequestException('Booking type must be "flight" or "hotel"');
  }

  async getBookingPolicies(
    rawType: string,
    bookingId: Types.ObjectId,
    user: AuthUser,
  ) {
    const bookingType = this.parseRouteBookingType(rawType);
    const booking =
      bookingType === BookingType.FLIGHT
        ? await this.flightBookingModel.findById(bookingId).lean()
        : await this.hotelBookingModel.findById(bookingId).lean();

    if (!booking) {
      throw new NotFoundException(`${bookingType} booking not found`);
    }

    if (user.role !== Role.ADMIN) {
      assertOwner(booking.userId, user.id);
    }

    const providerType =
      bookingType === BookingType.FLIGHT
        ? ProviderType.AIRLINE
        : ProviderType.HOTEL;
    const providerId =
      bookingType === BookingType.FLIGHT
        ? String((booking as FlightBooking).airlineId)
        : String((booking as HotelBooking).hotelId);

    const policies =
      booking.acceptedPolicySnapshot ??
      (await this.policiesService.getFor(providerType, providerId));

    return {
      bookingId: String(bookingId),
      bookingType,
      providerType,
      providerId,
      policiesAccepted: booking.policiesAccepted,
      policiesAcceptedAt: booking.policiesAcceptedAt,
      policies,
    };
  }

  async acceptBookingPolicies(
    rawType: string,
    bookingId: Types.ObjectId,
    user: AuthUser,
  ) {
    const bookingType = this.parseRouteBookingType(rawType);
    const booking =
      bookingType === BookingType.FLIGHT
        ? await this.flightBookingModel.findById(bookingId)
        : await this.hotelBookingModel.findById(bookingId);

    if (!booking) {
      throw new NotFoundException(`${bookingType} booking not found`);
    }

    assertOwner(booking.userId, user.id);

    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new ConflictException(
        `Policies can only be accepted for PENDING_PAYMENT bookings (current status: ${booking.status})`,
      );
    }

    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) {
      throw new ConflictException('The booking hold has expired');
    }

    const providerType =
      bookingType === BookingType.FLIGHT
        ? ProviderType.AIRLINE
        : ProviderType.HOTEL;
    const providerId =
      bookingType === BookingType.FLIGHT
        ? String((booking as FlightBookingDocument).airlineId)
        : String((booking as HotelBookingDocument).hotelId);

    const policySnapshot = await this.policiesService.getFor(
      providerType,
      providerId,
    );

    const acceptedAt = new Date();
    booking.policiesAccepted = true;
    booking.policiesAcceptedAt = acceptedAt;
    booking.acceptedPolicySnapshot = policySnapshot;
    await booking.save();

    return {
      bookingId: String(booking._id),
      bookingType,
      policiesAccepted: true,
      policiesAcceptedAt: acceptedAt,
      policies: policySnapshot,
    };
  }

  // =========================================================================
  // EVENT LISTENER: flight.cancelled (Emitted by M3 on FLT-06 -> 100% refunds)
  // =========================================================================

  @OnEvent(APP_CONSTANTS.EVENTS.FLIGHT_CANCELLED)
  async handleFlightCancelled(payload: {
    flightId: string;
    reason?: string;
  }): Promise<void> {
    if (!payload?.flightId || !Types.ObjectId.isValid(payload.flightId)) {
      return;
    }

    const flightObjectId = new Types.ObjectId(payload.flightId);
    const affected = await this.flightBookingModel.find({
      $or: [{ flightId: flightObjectId }, { returnFlightId: flightObjectId }],
      status: {
        $in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED],
      },
    });

    this.logger.log(
      `Processing flight.cancelled for flight ${payload.flightId}: ${affected.length} affected booking(s)`,
    );

    const now = new Date();
    for (const booking of affected) {
      const prevStatus = booking.status;

      if (prevStatus === BookingStatus.PENDING_PAYMENT) {
        const updated = await this.flightBookingModel.findOneAndUpdate(
          { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
          {
            $set: {
              status: BookingStatus.EXPIRED,
              expiredAt: now,
              cancellationReason:
                payload.reason ?? 'Flight cancelled by airline',
            },
          },
          { new: true },
        );
        if (!updated) continue;

        await this.flightInventoryService.releaseHold(
          updated.holdId ?? String(updated._id),
        );
        await this.paymentsService.cancelPendingPaymentForBooking(
          updated._id as Types.ObjectId,
          BookingType.FLIGHT,
        );
        await this.safeNotify(String(updated.userId), 'FLIGHT_CANCELLED', {
          bookingId: String(updated._id),
          flightId: payload.flightId,
          refundAmount: 0,
          message:
            'Your pending flight hold was released because the flight was cancelled.',
        });
      } else if (prevStatus === BookingStatus.CONFIRMED) {
        const updated = await this.flightBookingModel.findOneAndUpdate(
          { _id: booking._id, status: BookingStatus.CONFIRMED },
          {
            $set: {
              status: BookingStatus.CANCELLED,
              cancelledAt: now,
              cancelledBy: 'AIRLINE',
              cancellationReason:
                payload.reason ?? 'Flight cancelled by airline',
            },
          },
          { new: true },
        );
        if (!updated) continue;

        let refundId: string | null = null;
        if (updated.paymentId && updated.totalAmount > 0) {
          try {
            const refund = await this.refundsService.createRefund({
              userId: updated.userId,
              bookingId: updated._id as Types.ObjectId,
              bookingType: BookingType.FLIGHT,
              paymentId: updated.paymentId,
              amount: updated.totalAmount,
              refundPercentage: 100,
              reason:
                payload.reason ?? 'Flight cancelled by airline (100% refund)',
            });
            updated.refundId = refund._id as Types.ObjectId;
            await updated.save();
            refundId = String(refund._id);
          } catch (err: any) {
            this.logger.error(
              `100% refund failed for booking ${updated._id}: ${err?.message}`,
            );
          }
        }

        await this.safeNotify(
          String(updated.userId),
          'FLIGHT_CANCELLED_FULL_REFUND',
          {
            bookingId: String(updated._id),
            bookingReference: updated.bookingReference,
            flightId: payload.flightId,
            refundPercentage: 100,
            refundAmount: updated.totalAmount,
            refundId,
            message:
              'Your flight was cancelled by the airline. A 100% refund has been initiated.',
          },
        );
      }
    }
  }

  // =========================================================================
  // SCHEDULER JOBS (GEN-11 — Called by SchedulerService)
  // =========================================================================

  async expirePendingBookings(): Promise<{
    expiredFlights: number;
    expiredHotels: number;
  }> {
    const now = new Date();

    const expiredFlights = await this.flightBookingModel.find({
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: { $lte: now },
    });

    let expiredFlightCount = 0;
    for (const booking of expiredFlights) {
      const updated = await this.flightBookingModel.findOneAndUpdate(
        { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
        { $set: { status: BookingStatus.EXPIRED, expiredAt: now } },
        { new: true },
      );
      if (!updated) continue;

      expiredFlightCount++;
      await this.flightInventoryService.releaseHold(
        updated.holdId ?? String(updated._id),
      );
      await this.paymentsService.cancelPendingPaymentForBooking(
        updated._id as Types.ObjectId,
        BookingType.FLIGHT,
      );
      await this.safeNotify(String(updated.userId), 'BOOKING_EXPIRED', {
        bookingId: String(updated._id),
        bookingType: BookingType.FLIGHT,
        message:
          'Your flight booking hold expired before payment was completed.',
      });
    }

    const expiredHotels = await this.hotelBookingModel.find({
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: { $lte: now },
    });

    let expiredHotelCount = 0;
    for (const booking of expiredHotels) {
      const updated = await this.hotelBookingModel.findOneAndUpdate(
        { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
        { $set: { status: BookingStatus.EXPIRED, expiredAt: now } },
        { new: true },
      );
      if (!updated) continue;

      expiredHotelCount++;
      await this.hotelInventoryService.release(
        updated.holdId ?? String(updated._id),
      );
      await this.paymentsService.cancelPendingPaymentForBooking(
        updated._id as Types.ObjectId,
        BookingType.HOTEL,
      );
      await this.safeNotify(String(updated.userId), 'BOOKING_EXPIRED', {
        bookingId: String(updated._id),
        bookingType: BookingType.HOTEL,
        message:
          'Your hotel reservation hold expired before payment was completed.',
      });
    }

    return {
      expiredFlights: expiredFlightCount,
      expiredHotels: expiredHotelCount,
    };
  }

  async completePastBookings(): Promise<{
    completedFlights: number;
    completedHotels: number;
  }> {
    const now = new Date();

    const flightResult = await this.flightBookingModel.updateMany(
      {
        status: BookingStatus.CONFIRMED,
        $or: [
          { arrivalTime: { $ne: null, $lte: now } },
          { arrivalTime: null, departureTime: { $lte: now } },
        ],
      },
      { $set: { status: BookingStatus.COMPLETED, completedAt: now } },
    );

    const hotelResult = await this.hotelBookingModel.updateMany(
      {
        status: BookingStatus.CONFIRMED,
        checkOutDate: { $lte: now },
      },
      { $set: { status: BookingStatus.COMPLETED, completedAt: now } },
    );

    return {
      completedFlights: flightResult.modifiedCount,
      completedHotels: hotelResult.modifiedCount,
    };
  }

  private async safeNotify(
    userId: string,
    type: string,
    payload: Record<string, any>,
  ): Promise<void> {
    try {
      await this.notificationsService.notify(userId, type, payload);
    } catch (err: any) {
      this.logger.warn(`Notification (${type}) failed: ${err?.message}`);
    }
  }
}
