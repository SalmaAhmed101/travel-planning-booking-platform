import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { AccountStatus, Visibility } from '../common/enums';
import { paginate } from '../common/utils/paginate.util';
import { ItinerariesService } from './itineraries.service';
import { Itinerary } from './schemas/itinerary.schema';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import { PublicSearchQueryDto } from './dto/public-search-query.dto';
import {
  ActivityLean,
  BudgetLean,
  ItineraryExtras,
  ItineraryLean,
  TransportCostLean,
} from './itinerary.mapper';
import { toPublicDetail, toPublicSummary } from './public-itinerary.mapper';
import {
  ACTIVITY_IMAGE_DIR,
  copyImage,
  removeImageFile,
} from './utils/image-storage.util';

const MAX_PAGE_SIZE = 50;

const SORT_OPTIONS: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  title: { title: 1 },
  startDate: { startDate: 1 },
};

// Escapes characters like ( * . so user text is searched literally
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class PublicItinerariesService {
  constructor(
    @InjectModel(Itinerary.name)
    private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    private readonly itinerariesService: ItinerariesService,
  ) {}

  // ───────────── helpers ─────────────

  // READ-ONLY access to M2's users collection. The team rules do not let Itineraries import
  // the Accounts module, so we read just the two things we need (names, account status).
  private usersCollection(): any {
    return (this.itineraryModel.db as any).collection('users');
  }

  private async inactiveOwnerIds(): Promise<Types.ObjectId[]> {
    const rows = await this.usersCollection()
      .find(
        { accountStatus: { $ne: AccountStatus.ACTIVE } },
        { projection: { _id: 1 } },
      )
      .toArray();
    return rows.map((r: any) => r._id);
  }

  private async authorNames(
    ownerIds: Types.ObjectId[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ownerIds.map(String))].map(
      (id) => new Types.ObjectId(id),
    );
    if (unique.length === 0) return new Map();

    const rows = await this.usersCollection()
      .find({ _id: { $in: unique } }, { projection: { fullName: 1 } })
      .toArray();
    return new Map<string, string>(
      rows.map(
        (r: any) => [String(r._id), String(r.fullName)] as [string, string],
      ),
    );
  }

  // The ONE definition of "publicly visible"
  private async publicFilter(): Promise<Record<string, any>> {
    const inactive = await this.inactiveOwnerIds();
    return {
      visibility: Visibility.PUBLIC,
      isHidden: false,
      ...(inactive.length > 0 ? { ownerId: { $nin: inactive } } : {}),
    };
  }

  private async loadChildren(
    itineraryId: Types.ObjectId,
  ): Promise<Required<ItineraryExtras>> {
    const [activities, budgetEntries, transportCosts] = await Promise.all([
      this.activityModel.find({ itineraryId }).lean(),
      this.budgetModel
        .find({ itineraryId })
        .sort({ createdAt: 1, _id: 1 })
        .lean(),
      this.transportModel
        .find({ itineraryId })
        .sort({ createdAt: 1, _id: 1 })
        .lean(),
    ]);
    return {
      activities: activities as unknown as ActivityLean[],
      budgetEntries: budgetEntries as unknown as BudgetLean[],
      transportCosts: transportCosts as unknown as TransportCostLean[],
    };
  }

  // ───────────── ITN-20 / ITN-21: search ─────────────

  async search(query: PublicSearchQueryDto) {
    if (
      query.minDays !== undefined &&
      query.maxDays !== undefined &&
      query.minDays > query.maxDays
    ) {
      throw new BadRequestException('minDays must not be greater than maxDays');
    }

    const page = query.page ?? 1;
    const pageSize = Math.min(
      query.pageSize ?? APP_CONSTANTS.PAGE_SIZE,
      MAX_PAGE_SIZE,
    );
    const sort = SORT_OPTIONS[query.sort ?? 'newest'];

    const filter = await this.publicFilter();
    if (query.q) filter.title = { $regex: escapeRegex(query.q), $options: 'i' };
    if (query.country) filter.countries = query.country;
    if (query.city) filter['days.city'] = query.city;

    // Trip length = number of days in the itinerary
    const daysCount = { $size: { $ifNull: ['$days', []] } };
    const lengthChecks: Record<string, any>[] = [];
    if (query.minDays !== undefined)
      lengthChecks.push({ $gte: [daysCount, query.minDays] });
    if (query.maxDays !== undefined)
      lengthChecks.push({ $lte: [daysCount, query.maxDays] });
    if (lengthChecks.length > 0) {
      filter.$expr =
        lengthChecks.length === 1 ? lengthChecks[0] : { $and: lengthChecks };
    }

    const [rows, total] = await Promise.all([
      this.itineraryModel
        .find(filter)
        .sort({ ...sort, _id: 1 }) // _id as tie-breaker = stable pagination
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.itineraryModel.countDocuments(filter),
    ]);

    const items = rows as unknown as ItineraryLean[];
    const names = await this.authorNames(items.map((r) => r.ownerId));

    return paginate(
      items.map((r) =>
        toPublicSummary(r, names.get(String(r.ownerId)) ?? null),
      ),
      total,
      page,
      pageSize,
    );
  }

  // ───────────── ITN-21: public view ─────────────

  async getPublicDetail(id: Types.ObjectId) {
    const it = (await this.itineraryModel
      .findOne({ _id: id, ...(await this.publicFilter()) })
      .lean()) as unknown as ItineraryLean | null;
    if (!it) {
      throw new NotFoundException('Itinerary not found');
    }

    const [extras, names] = await Promise.all([
      this.loadChildren(it._id),
      this.authorNames([it.ownerId]),
    ]);
    return toPublicDetail(it, extras, names.get(String(it.ownerId)) ?? null);
  }

  // ───────────── ITN-21: clone with attribution ─────────────

  async clone(id: Types.ObjectId, userId: string) {
    const source = (await this.itineraryModel
      .findOne({ _id: id, ...(await this.publicFilter()) })
      .lean()) as unknown as ItineraryLean | null;
    if (!source) {
      throw new NotFoundException('Itinerary not found');
    }

    const [children, names] = await Promise.all([
      this.loadChildren(source._id),
      this.authorNames([source.ownerId]),
    ]);

    // Every day gets a NEW id; remember old -> new so children can be re-pointed
    const dayIdMap = new Map<string, Types.ObjectId>();
    const newDays = source.days.map((day) => {
      const newId = new Types.ObjectId();
      dayIdMap.set(String(day._id), newId);
      return {
        _id: newId,
        city: day.city,
        ...(day.title ? { title: day.title } : {}),
      };
    });

    // The copy is PRIVATE and belongs to the current user
    const created = await this.itineraryModel.create({
      ownerId: new Types.ObjectId(userId),
      title: source.title,
      countries: source.countries,
      startDate: source.startDate,
      visibility: Visibility.PRIVATE,
      isHidden: false,
      days: newDays,
      clonedFrom: {
        itineraryId: source._id,
        ownerId: source.ownerId,
        ownerName: names.get(String(source.ownerId)),
        title: source.title,
      },
    });

    const copiedFiles: string[] = []; // so we can delete them again if something fails

    try {
      // Activities (with their own copies of the image files)
      const activityDocs: Record<string, any>[] = [];
      for (const activity of children.activities) {
        const newDayId = dayIdMap.get(String(activity.dayId));
        if (!newDayId) continue;

        const images: { _id: Types.ObjectId; url: string; filename: string }[] =
          [];
        for (const image of activity.images ?? []) {
          const copy = await copyImage(ACTIVITY_IMAGE_DIR, image.filename);
          if (copy) {
            copiedFiles.push(copy.filename);
            images.push({
              _id: new Types.ObjectId(),
              url: copy.url,
              filename: copy.filename,
            });
          }
        }

        activityDocs.push({
          itineraryId: created._id,
          dayId: newDayId,
          title: activity.title,
          description: activity.description,
          startTime: activity.startTime,
          endTime: activity.endTime,
          location: activity.location,
          order: activity.order,
          images,
        });
      }
      if (activityDocs.length > 0)
        await this.activityModel.insertMany(activityDocs);

      // Budget entries
      const budgetDocs = children.budgetEntries
        .filter((b) => dayIdMap.has(String(b.dayId)))
        .map((b) => ({
          itineraryId: created._id,
          dayId: dayIdMap.get(String(b.dayId)),
          category: b.category,
          amount: b.amount,
          currency: b.currency,
          description: b.description,
        }));
      if (budgetDocs.length > 0) await this.budgetModel.insertMany(budgetDocs);

      // Intercity transport costs
      const transportDocs = children.transportCosts.map((t) => ({
        itineraryId: created._id,
        fromCity: t.fromCity,
        toCity: t.toCity,
        mode: t.mode,
        amount: t.amount,
        currency: t.currency,
        description: t.description,
      }));
      if (transportDocs.length > 0)
        await this.transportModel.insertMany(transportDocs);
    } catch (err) {
      // Rollback: remove the half-built clone (+ its children) and any copied image files
      await this.itinerariesService.remove(created._id);
      for (const filename of copiedFiles) {
        await removeImageFile(ACTIVITY_IMAGE_DIR, filename);
      }
      throw err;
    }

    return this.itinerariesService.getMine(created._id, userId);
  }
}
