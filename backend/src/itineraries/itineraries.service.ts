import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { Visibility } from '../common/enums';
import { assertOwner } from '../common/utils/ownership.util';
import { paginate } from '../common/utils/paginate.util';
import { Itinerary } from './schemas/itinerary.schema';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import { ItineraryBookingLink } from './schemas/itinerary-booking-link.schema';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { AddDayDto, ReorderDaysDto, UpdateDayDto } from './dto/day.dto';
import { ListItinerariesQueryDto } from './dto/list-itineraries-query.dto';
import {
  ActivityLean,
  BookingLinkLean,
  BudgetLean,
  ItineraryLean,
  TransportCostLean,
  toItineraryResponse,
  toItinerarySummary,
} from './itinerary.mapper';
import { isValidDateOnly } from './utils/date.util';
import {
  ACTIVITY_IMAGE_DIR,
  removeImageFile,
} from './utils/image-storage.util';

// Allowed values for ?sort= (anything else is rejected with a 400)
const SORT_OPTIONS: Record<string, Record<string, 1 | -1>> = {
  updatedAt: { updatedAt: 1 },
  '-updatedAt': { updatedAt: -1 },
  createdAt: { createdAt: 1 },
  '-createdAt': { createdAt: -1 },
  startDate: { startDate: 1 },
  '-startDate': { startDate: -1 },
  title: { title: 1 },
  '-title': { title: -1 },
};
const MAX_PAGE_SIZE = 50;

// Escapes characters like ( * . so user text is searched literally (regex injection)
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name)
    private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    @InjectModel(ItineraryBookingLink.name)
    private readonly bookingLinkModel: Model<ItineraryBookingLink>,
  ) {}

  // ───────────────────────── helpers ─────────────────────────

  private toObjectId(id: Types.ObjectId | string): Types.ObjectId {
    if (!Types.ObjectId.isValid(String(id))) {
      throw new BadRequestException('Invalid id');
    }
    return new Types.ObjectId(String(id));
  }

  private assertValidStartDate(startDate: string): void {
    if (!isValidDateOnly(startDate)) {
      throw new BadRequestException(
        'startDate must be a real date in YYYY-MM-DD format',
      );
    }
  }

  // Loads an itinerary and makes sure the current user owns it.
  // Not found OR not yours -> the same 404, so nobody can probe for other users' ids.
  private async loadOwned(
    id: Types.ObjectId | string,
    userId: string,
  ): Promise<ItineraryLean> {
    const it = await this.itineraryModel.findById(this.toObjectId(id)).lean();
    if (!it) {
      throw new NotFoundException('Itinerary not found');
    }
    assertOwner(it.ownerId, userId);
    return it as unknown as ItineraryLean;
  }

  private assertDayExists(
    it: ItineraryLean,
    dayId: Types.ObjectId | string,
  ): void {
    if (!it.days.some((d) => String(d._id) === String(dayId))) {
      throw new NotFoundException('Day not found in this itinerary');
    }
  }

  // Loads the children (activities, budgets, transport costs, booking links) and builds the
  // full OWNER detail
  private async buildDetail(it: ItineraryLean) {
    const [activities, budgetEntries, transportCosts, bookingLinks] =
      await Promise.all([
        this.activityModel.find({ itineraryId: it._id }).lean(),
        this.budgetModel
          .find({ itineraryId: it._id })
          .sort({ createdAt: 1, _id: 1 })
          .lean(),
        this.transportModel
          .find({ itineraryId: it._id })
          .sort({ createdAt: 1, _id: 1 })
          .lean(),
        this.bookingLinkModel
          .find({ itineraryId: it._id })
          .sort({ createdAt: 1, _id: 1 })
          .lean(),
      ]);

    return toItineraryResponse(
      it,
      {
        activities: activities as unknown as ActivityLean[],
        budgetEntries: budgetEntries as unknown as BudgetLean[],
        transportCosts: transportCosts as unknown as TransportCostLean[],
      },
      bookingLinks as unknown as BookingLinkLean[],
    );
  }

  // Deletes matching activities AND their image files from disk
  private async deleteActivitiesWithFiles(
    filter: Record<string, any>,
  ): Promise<void> {
    const activities = await this.activityModel
      .find(filter)
      .select('images')
      .lean();
    await this.activityModel.deleteMany(filter);
    for (const activity of activities) {
      for (const image of activity.images ?? []) {
        await removeImageFile(ACTIVITY_IMAGE_DIR, image.filename);
      }
    }
  }

  // ───────────────────── ITN-01 / ITN-03 / ITN-20 ─────────────────────

  async create(userId: string, dto: CreateItineraryDto) {
    this.assertValidStartDate(dto.startDate);

    const created = await this.itineraryModel.create({
      ownerId: new Types.ObjectId(userId),
      title: dto.title,
      countries: dto.countries,
      startDate: dto.startDate,
      visibility: dto.visibility ?? Visibility.PRIVATE,
    });

    return toItineraryResponse(created.toObject() as unknown as ItineraryLean);
  }

  // ITN-03: my itineraries, paginated (page size 10 by default, GEN-05)
  async listMine(userId: string, query: ListItinerariesQueryDto) {
    const page = query.page ?? 1;
    const pageSize = Math.min(
      query.pageSize ?? APP_CONSTANTS.PAGE_SIZE,
      MAX_PAGE_SIZE,
    );

    const sortKey = query.sort ?? '-updatedAt';
        const sort = SORT_OPTIONS[sortKey];
    if (!sort) {
      throw new BadRequestException(
        `sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`,
      );
    }

    const filter: Record<string, any> = { ownerId: new Types.ObjectId(userId) };
    if (query.visibility) filter.visibility = query.visibility;
    if (query.search) {
      filter.title = { $regex: escapeRegex(query.search), $options: 'i' };
    }

    const [rows, total] = await Promise.all([
      this.itineraryModel
        .find(filter)
        // _id as tie-breaker = stable pagination
        .sort({ ...sort, _id: 1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.itineraryModel.countDocuments(filter),
    ]);

    return paginate(
      rows.map((r) => toItinerarySummary(r as unknown as ItineraryLean)),
      total,
      page,
      pageSize,
    );
  }

  // Full detail: days (with activities, budget entries, bookings), city groups, transport costs
  async getMine(id: Types.ObjectId, userId: string) {
    const it = await this.loadOwned(id, userId);
    return this.buildDetail(it);
  }

  // ITN-01 edit + ITN-20 visibility switch (visibility is just one of the fields)
  async update(id: Types.ObjectId, userId: string, dto: UpdateItineraryDto) {
    const it = await this.loadOwned(id, userId);

    const set: Record<string, unknown> = {};
    if (dto.title !== undefined) set.title = dto.title;
    if (dto.countries !== undefined) set.countries = dto.countries;
    if (dto.visibility !== undefined) set.visibility = dto.visibility;
    if (dto.startDate !== undefined) {
      this.assertValidStartDate(dto.startDate);
      set.startDate = dto.startDate;
    }
    if (Object.keys(set).length === 0) {
      throw new BadRequestException('Provide at least one field to update');
    }

    // Because dates are derived, changing startDate automatically shifts every day's date
    await this.itineraryModel.updateOne({ _id: it._id }, { $set: set });
    return this.getMine(it._id, userId);
  }

  // User-facing delete: ownership check first, then the shared cascade delete
  async deleteMine(id: Types.ObjectId, userId: string) {
    const it = await this.loadOwned(id, userId);
    await this.remove(it._id);
    return { message: 'Itinerary deleted' };
  }

  // ───────────────────── ITN-05: add / edit days ─────────────────────

  async addDay(id: Types.ObjectId, userId: string, dto: AddDayDto) {
    const it = await this.loadOwned(id, userId);
    const count = it.days.length;

    if (count >= APP_CONSTANTS.MAX_ITINERARY_DAYS) {
      throw new BadRequestException(
        `An itinerary can have at most ${APP_CONSTANTS.MAX_ITINERARY_DAYS} days`,
      );
    }

    const position = dto.position ?? count + 1; // 1-based, default = at the end
    if (position > count + 1) {
      throw new BadRequestException(
        `position must be between 1 and ${count + 1}`,
      );
    }

    const newDay = {
      _id: new Types.ObjectId(),
      city: dto.city,
      ...(dto.title ? { title: dto.title } : {}),
    };

    // $push + $position inserts at an exact index in one atomic step
    await this.itineraryModel.updateOne(
      { _id: it._id },
      { $push: { days: { $each: [newDay], $position: position - 1 } } },
    );

    return this.getMine(it._id, userId);
  }

  async updateDay(
    id: Types.ObjectId,
    dayId: Types.ObjectId,
    userId: string,
    dto: UpdateDayDto,
  ) {
    const it = await this.loadOwned(id, userId);
    this.assertDayExists(it, dayId);

    // "days.$.city" = the city of the array item that matched 'days._id' below
    const set: Record<string, unknown> = {};
    if (dto.city !== undefined) set['days.$.city'] = dto.city;
    if (dto.title !== undefined) set['days.$.title'] = dto.title;
    if (Object.keys(set).length === 0) {
      throw new BadRequestException('Provide at least one field to update');
    }

    await this.itineraryModel.updateOne(
      { _id: it._id, 'days._id': dayId },
      { $set: set },
    );
    return this.getMine(it._id, userId);
  }

  // ───────────────────── ITN-07: delete a day ─────────────────────

  async deleteDay(id: Types.ObjectId, dayId: Types.ObjectId, userId: string) {
    const it = await this.loadOwned(id, userId);
    this.assertDayExists(it, dayId);

    // Remove the day from the array. Later days shift up automatically, so their
    // numbers and dates are renumbered for free (they are derived).
    await this.itineraryModel.updateOne(
      { _id: it._id },
      { $pull: { days: { _id: dayId } } },
    );

    // Cascade: this day's activities (and their image files), budget entries and booking links
    await Promise.all([
      this.deleteActivitiesWithFiles({ itineraryId: it._id, dayId }),
      this.budgetModel.deleteMany({ itineraryId: it._id, dayId }),
      this.bookingLinkModel.deleteMany({ itineraryId: it._id, dayId }),
    ]);

    return this.getMine(it._id, userId);
  }

  // ───────────────────── ITN-08: reorder days ─────────────────────

  async reorderDays(id: Types.ObjectId, userId: string, dto: ReorderDaysDto) {
    const it = await this.loadOwned(id, userId);

    const current = it.days.map((d) => String(d._id));
    const requested = dto.dayIds;
    const isSameSet =
      requested.length === current.length &&
      requested.every((x) => current.includes(x));
    if (!isSameSet) {
      throw new BadRequestException(
        'dayIds must list every day of the itinerary exactly once',
      );
    }

    const byId = new Map(it.days.map((d) => [String(d._id), d]));
    const reordered = requested.map((dayId) => byId.get(dayId)!);

    await this.itineraryModel.updateOne(
      { _id: it._id },
      { $set: { days: reordered } },
    );
    return this.getMine(it._id, userId);
  }

  // ───────────────────── Contract methods ─────────────────────
  // These return RAW database objects (with _id and ownerId).
  // Member 7 uses all four; my own services use getOwned.

  // Public + not hidden, otherwise null
  async getPublic(id: string): Promise<any> {
    if (!Types.ObjectId.isValid(String(id))) return null;
    return this.itineraryModel
      .findOne({ _id: id, visibility: Visibility.PUBLIC, isHidden: false })
      .lean();
  }

    // The itinerary if the user owns it, otherwise a 404
  async getOwned(id: string, userId: string): Promise<any> {
    return this.loadOwned(id, userId);
  }

  // Bump updatedAt when child collections (activities, budgets, transport, bookings) change
  async touch(id: Types.ObjectId | string): Promise<void> {
    await this.itineraryModel.updateOne(
      { _id: this.toObjectId(id) },
      { $set: { updatedAt: new Date() } },
    );
  }
  // Admin moderation: hide / unhide an itinerary
  async setHidden(id: string, isHidden: boolean): Promise<any> {
    const updated = await this.itineraryModel
      .findByIdAndUpdate(
        this.toObjectId(id),
        { $set: { isHidden } },
        { new: true },
      )
      .lean();
    if (!updated) {
      throw new NotFoundException('Itinerary not found');
    }
    return updated;
  }

  // Cascade delete (no ownership check: used by users via deleteMine AND by admins)
  async remove(id: Types.ObjectId | string): Promise<void> {
    const _id = this.toObjectId(id);
    await this.deleteActivitiesWithFiles({ itineraryId: _id });
    await Promise.all([
      this.budgetModel.deleteMany({ itineraryId: _id }),
      this.transportModel.deleteMany({ itineraryId: _id }),
      this.bookingLinkModel.deleteMany({ itineraryId: _id }),
    ]);
    await this.itineraryModel.deleteOne({ _id });
  }
}
