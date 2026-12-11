import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { BookingLookupService } from './booking-lookup.service';
import { ItinerariesService } from './itineraries.service';
import { ItineraryBookingLink } from './schemas/itinerary-booking-link.schema';
import { AttachBookingDto } from './dto/attach-booking.dto';
import { BookingLinkLean, toBookingLinkResponse } from './itinerary.mapper';

@Injectable()
export class ItineraryBookingsService {
  constructor(
    @InjectModel(ItineraryBookingLink.name)
    private readonly linkModel: Model<ItineraryBookingLink>,
    private readonly itinerariesService: ItinerariesService,
    private readonly bookingLookup: BookingLookupService,
  ) {}

  async attach(
    itineraryId: Types.ObjectId,
    userId: string,
    dto: AttachBookingDto,
  ) {
    // 1. Ownership (404 if it is not yours)
    const it = await this.itinerariesService.getOwned(
      String(itineraryId),
      userId,
    );

    // 2. The day must belong to THIS itinerary
    if (!it.days.some((d: any) => String(d._id) === dto.dayId)) {
      throw new NotFoundException('Day not found in this itinerary');
    }

    // 3. The booking must exist and belong to the current user (404 otherwise)
    const bookingId = new Types.ObjectId(dto.bookingId);
    const booking = await this.bookingLookup.findOwnedBooking(
      dto.bookingType,
      bookingId,
      userId,
    );

    // 4. Only confirmed bookings can be attached
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException(
        `Only CONFIRMED bookings can be attached to an itinerary (this booking is ${booking.status ?? 'in an unknown state'})`,
      );
    }

    // 5. Not attached already?
    const alreadyLinked = await this.linkModel.exists({
      itineraryId: it._id,
      bookingType: dto.bookingType,
      bookingId,
    });
    if (alreadyLinked) {
      throw new ConflictException(
        'This booking is already attached to this itinerary',
      );
    }

    try {
      const created = await this.linkModel.create({
        itineraryId: it._id,
        dayId: new Types.ObjectId(dto.dayId),
        ownerId: new Types.ObjectId(userId),
        bookingType: dto.bookingType,
        bookingId,
        status: booking.status,
        reference: booking.reference,
      });
      await this.itinerariesService.touch(it._id);
      return toBookingLinkResponse(
        created.toObject() as unknown as BookingLinkLean,
      );
    } catch (err: any) {
      // Two requests at the same instant: the unique index catches the second one
      if (err?.code === 11000) {
        throw new ConflictException(
          'This booking is already attached to this itinerary',
        );
      }
      throw err;
    }
  }
}
