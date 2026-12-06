import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { BookingStatus, ProviderType, RefundStatus } from '../common/enums';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../bookings/schemas/hotel-booking.schema';
import { Refund, RefundDocument } from '../payments/schemas/refund.schema';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

export interface ProviderAnalyticsItem {
  providerId: string;
  providerName: string;
  providerType: ProviderType;
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  pendingBookings: number;
  expiredBookings: number;
  grossRevenue: number;
  refundedAmount: number;
  netRevenue: number;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    @InjectModel(Refund.name)
    private readonly refundModel: Model<RefundDocument>,
    private readonly configService: ConfigService,
  ) {}

  async getAdminAnalytics(query: AnalyticsQueryDto) {
    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;
    if (toDate && query.to && query.to.length === 10) {
      toDate.setUTCHours(23, 59, 59, 999);
    }
    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details: [
          {
            property: 'from',
            constraints: { range: '"from" date must not be after "to" date' },
          },
        ],
      });
    }

    const dateMatch: Record<string, Date> = {};
    if (fromDate) dateMatch.$gte = fromDate;
    if (toDate) dateMatch.$lte = toDate;
    const bookingFilter =
      Object.keys(dateMatch).length > 0 ? { createdAt: dateMatch } : {};

    const providerFilter = query.providerType ?? 'all';
    const includeAirlines =
      providerFilter === 'all' || providerFilter === 'airline';
    const includeHotels =
      providerFilter === 'all' || providerFilter === 'hotel';

    const [flightBookings, hotelBookings] = await Promise.all([
      includeAirlines
        ? this.flightBookingModel.find(bookingFilter).lean()
        : Promise.resolve([]),
      includeHotels
        ? this.hotelBookingModel.find(bookingFilter).lean()
        : Promise.resolve([]),
    ]);

    const allBookingIds: Types.ObjectId[] = [
      ...flightBookings.map((b) => b._id as Types.ObjectId),
      ...hotelBookings.map((b) => b._id as Types.ObjectId),
    ];

    const refunds =
      allBookingIds.length > 0
        ? await this.refundModel
            .find({
              bookingId: { $in: allBookingIds },
              status: RefundStatus.REFUNDED,
            })
            .lean()
        : [];

    const refundByBookingId = new Map<string, number>();
    for (const r of refunds) {
      const key = String(r.bookingId);
      refundByBookingId.set(
        key,
        Math.round(((refundByBookingId.get(key) ?? 0) + r.amount) * 100) / 100,
      );
    }

    const providerMap = new Map<string, ProviderAnalyticsItem>();

    const recordBooking = (
      providerType: ProviderType,
      providerId: string,
      providerName: string,
      bookingId: string,
      status: BookingStatus,
      totalAmount: number,
      hasPayment: boolean,
    ) => {
      const key = `${providerType}:${providerId}`;
      let entry = providerMap.get(key);
      if (!entry) {
        entry = {
          providerId,
          providerName:
            providerName ||
            `${providerType.toUpperCase()} ${providerId.slice(-6)}`,
          providerType,
          totalBookings: 0,
          confirmedBookings: 0,
          completedBookings: 0,
          cancelledBookings: 0,
          pendingBookings: 0,
          expiredBookings: 0,
          grossRevenue: 0,
          refundedAmount: 0,
          netRevenue: 0,
        };
        providerMap.set(key, entry);
      } else if (
        providerName &&
        entry.providerName.startsWith(`${providerType.toUpperCase()} `)
      ) {
        entry.providerName = providerName;
      }

      entry.totalBookings += 1;
      if (status === BookingStatus.CONFIRMED) entry.confirmedBookings += 1;
      else if (status === BookingStatus.COMPLETED) entry.completedBookings += 1;
      else if (status === BookingStatus.CANCELLED) entry.cancelledBookings += 1;
      else if (status === BookingStatus.PENDING_PAYMENT)
        entry.pendingBookings += 1;
      else if (status === BookingStatus.EXPIRED) entry.expiredBookings += 1;

      const wasPaid =
        status === BookingStatus.CONFIRMED ||
        status === BookingStatus.COMPLETED ||
        (status === BookingStatus.CANCELLED && hasPayment);

      if (wasPaid) {
        entry.grossRevenue =
          Math.round((entry.grossRevenue + totalAmount) * 100) / 100;
      }

      const refunded = refundByBookingId.get(bookingId) ?? 0;
      if (refunded > 0) {
        entry.refundedAmount =
          Math.round((entry.refundedAmount + refunded) * 100) / 100;
      }
    };

    for (const fb of flightBookings) {
      recordBooking(
        ProviderType.AIRLINE,
        String(fb.airlineId),
        fb.airlineName || '',
        String(fb._id),
        fb.status,
        fb.totalAmount,
        Boolean(fb.paymentId),
      );
    }

    for (const hb of hotelBookings) {
      recordBooking(
        ProviderType.HOTEL,
        String(hb.hotelId),
        hb.hotelName || '',
        String(hb._id),
        hb.status,
        hb.totalAmount,
        Boolean(hb.paymentId),
      );
    }

    const providers = Array.from(providerMap.values())
      .map((p) => ({
        ...p,
        netRevenue:
          Math.round(Math.max(0, p.grossRevenue - p.refundedAmount) * 100) /
          100,
      }))
      .sort(
        (a, b) =>
          b.netRevenue - a.netRevenue || b.totalBookings - a.totalBookings,
      );

    const summary = providers.reduce(
      (acc, p) => {
        acc.totalBookings += p.totalBookings;
        acc.activeBookings += p.confirmedBookings + p.completedBookings;
        acc.cancelledBookings += p.cancelledBookings;
        acc.grossRevenue =
          Math.round((acc.grossRevenue + p.grossRevenue) * 100) / 100;
        acc.totalRefunded =
          Math.round((acc.totalRefunded + p.refundedAmount) * 100) / 100;
        acc.netRevenue =
          Math.round((acc.netRevenue + p.netRevenue) * 100) / 100;
        return acc;
      },
      {
        totalBookings: 0,
        activeBookings: 0,
        cancelledBookings: 0,
        grossRevenue: 0,
        totalRefunded: 0,
        netRevenue: 0,
      },
    );

    const currency = (
      this.configService.get<string>('PLATFORM_CURRENCY') ||
      APP_CONSTANTS.PLATFORM_CURRENCY
    ).toUpperCase();

    return {
      period: {
        from: query.from ?? null,
        to: query.to ?? null,
      },
      providerType: providerFilter,
      currency,
      summary,
      providers,
    };
  }
}
