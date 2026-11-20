import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel } from './schemas/hotel.schema';
import { HotelBooking } from '../bookings/schemas/hotel-booking.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { paginate } from '../common/utils/paginate.util';
import { isValidDateOnly } from '../rooms/date-range.util';
import {
  HOTEL_RESERVATION_STATUSES,
  HotelReservationsQueryDto,
} from './dto/hotel-reservations-query.dto';

// HTL-22: the assigned hotel moderator's list of reservations for their hotel.
// Ownership is checked by @ModeratorOf('hotel') on the route.
@Injectable()
export class HotelReservationsService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBooking>,
  ) {}

  async list(hotelId: Types.ObjectId, query: HotelReservationsQueryDto) {
    if (!(await this.hotelModel.exists({ _id: hotelId }))) {
      throw new NotFoundException('Hotel not found');
    }
    for (const [field, value] of [
      ['from', query.from],
      ['to', query.to],
    ] as const) {
      if (value !== undefined && !isValidDateOnly(value)) {
        throw new BadRequestException(`${field} must be a real date`);
      }
    }
    if (query.from && query.to && query.from > query.to) {
      throw new BadRequestException('from must not be after to');
    }

    const filter: Record<string, unknown> = {
      hotelId,
      status: query.status ?? { $in: HOTEL_RESERVATION_STATUSES },
    };
    // stays that overlap [from, to]
    if (query.from) filter.checkOut = { $gt: query.from };
    if (query.to) filter.checkIn = { $lte: query.to };

    const page = query.page ?? 1;
    const pageSize = APP_CONSTANTS.PAGE_SIZE;
    const [rows, total] = await Promise.all([
      this.hotelBookingModel
        .find(filter)
        .select(
          'bookingReference status checkIn checkOut nights rooms totalAmount currency userId confirmedAt cancelledAt createdAt',
        )
        .populate('userId', 'fullName email phone')
        .sort({ checkIn: 1, _id: 1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<any[]>(),
      this.hotelBookingModel.countDocuments(filter),
    ]);

    const items = rows.map((b) => ({
      bookingId: String(b._id),
      bookingReference: b.bookingReference ?? null,
      status: b.status,
      guest: b.userId
        ? {
            fullName: b.userId.fullName,
            email: b.userId.email,
            phone: b.userId.phone ?? null,
          }
        : null,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      nights: b.nights,
      rooms: (b.rooms ?? []).map((r: any) => ({
        roomId: String(r.roomId),
        roomNumber: r.roomNumber,
        type: r.type,
        adults: r.adults,
        childrenAges: r.childrenAges ?? [],
      })),
      totalAmount: b.totalAmount,
      currency: b.currency,
      confirmedAt: b.confirmedAt ?? null,
      cancelledAt: b.cancelledAt ?? null,
    }));
    return paginate(items, total, page, pageSize);
  }
}
