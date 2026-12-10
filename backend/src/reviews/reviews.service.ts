import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, BookingType } from '../common/enums';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingsService } from '../bookings/bookings.service';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { paginate } from '../common/utils/paginate.util';
import { HotelsService } from '../hotels/hotels.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { Review, ReviewDocument } from './schemas/review.schema';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    private readonly bookingsService: BookingsService,
    private readonly hotelsService: HotelsService,
  ) {}

  // HTL-23: review a completed stay
  async create(
    bookingId: Types.ObjectId,
    userId: string,
    dto: CreateReviewDto,
  ) {
    const hotelId = await this.getReviewableHotelId(bookingId, userId);

    const existing = await this.reviewModel.exists({ bookingId });
    if (existing) throw new ConflictException('You already reviewed this stay');

    let review: ReviewDocument;
    try {
      review = await this.reviewModel.create({
        hotelId,
        bookingId,
        authorId: new Types.ObjectId(userId),
        rating: dto.rating,
        comment: dto.comment ?? '',
      });
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new ConflictException('You already reviewed this stay');
      }
      throw e;
    }
    await this.refreshHotelRating(hotelId);
    return review;
  }

    // HTL-23: load one of my own reviews for the edit page
  async findMineOne(id: Types.ObjectId, userId: string) {
    return this.findOwned(id, userId);
  }

  // HTL-23: edit my review
  async update(id: Types.ObjectId, userId: string, dto: UpdateReviewDto) {
    const review = await this.findOwned(id, userId);
    if (dto.rating !== undefined) review.rating = dto.rating;
    if (dto.comment !== undefined) review.comment = dto.comment;
    await review.save();
    await this.refreshHotelRating(review.hotelId);
    return review;
  }

  // HTL-23: delete my review
  async remove(id: Types.ObjectId, userId: string) {
    const review = await this.findOwned(id, userId);
    await review.deleteOne();
    await this.refreshHotelRating(review.hotelId);
    return { message: 'Review deleted' };
  }

  // HTL-24: reviews of a hotel + rating stats (public)
  async listForHotel(hotelId: Types.ObjectId, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const filter: Record<string, any> = { hotelId, isHidden: false };

    const [items, total, stats] = await Promise.all([
      this.reviewModel
        .find(filter)
        .populate('authorId', 'fullName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.reviewModel.countDocuments(filter),
      this.getStats(hotelId),
    ]);

    const mapped = items.map((r: any) => {
      const { authorId, ...rest } = r;
      return {
        ...rest,
        author: {
          id: authorId?._id ?? authorId,
          fullName: authorId?.fullName ?? null,
        },
      };
    });
    return { stats, reviews: paginate(mapped, total, page, pageSize) };
  }

  // average + count + how many reviews per star (hidden reviews ignored)
  async getStats(hotelId: Types.ObjectId) {
    const rows: { _id: number; count: number }[] =
      await this.reviewModel.aggregate([
        { $match: { hotelId, isHidden: false } },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]);
    const distribution: Record<string, number> = {
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0,
    };
    let count = 0;
    let sum = 0;
    for (const r of rows) {
      distribution[String(r._id)] = r.count;
      count += r.count;
      sum += r._id * r.count;
    }
    const average = count ? Math.round((sum / count) * 10) / 10 : 0;
    return { average, count, distribution };
  }

  // keeps Hotel.averageRating / ratingCount in sync (also used by admin hide later)
  async refreshHotelRating(hotelId: Types.ObjectId) {
    const { average, count } = await this.getStats(hotelId);
    await this.hotelsService.updateRating(hotelId, average, count);
  }

  // ---- helpers ----

  private async findOwned(id: Types.ObjectId, userId: string) {
    const review = await this.reviewModel.findById(id);
    if (!review) throw new NotFoundException('Review not found');
    if (String(review.authorId) !== String(userId)) {
      throw new ForbiddenException('You can only change your own reviews');
    }
    return review;
  }

    // HTL-23: the stay must be completed and belong to this user
  private async getReviewableHotelId(
    bookingId: Types.ObjectId,
    userId: string,
  ): Promise<Types.ObjectId> {
    const completed = await this.bookingsService.isCompletedReservation(
      userId,
      String(bookingId),
    );
    if (!completed) {
      throw new ForbiddenException(
        'You can only review a completed stay that you booked',
      );
    }

    // isCompletedReservation only says yes/no, so fetch the booking to get its hotel
    const result: any = await this.bookingsService.findForUser(userId, {
      type: BookingType.HOTEL,
      status: BookingStatus.COMPLETED,
      page: 1,
      pageSize: 100,
    });
    const booking: any = (result?.items ?? []).find(
      (b: any) => String(b._id) === String(bookingId),
    );
    const raw =
      booking?.hotelId ?? booking?.hotel ?? booking?.rooms?.[0]?.hotelId;
    const hotelId = raw?._id ?? raw;
    if (!hotelId) {
      throw new BadRequestException('This booking has no hotel');
    }
    return new Types.ObjectId(String(hotelId));
  }}