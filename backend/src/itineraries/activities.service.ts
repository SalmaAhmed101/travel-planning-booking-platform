import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UploadsService } from '../uploads/uploads.service';
import { ItinerariesService } from './itineraries.service';
import { Activity } from './schemas/activity.schema';
import { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';
import { ActivityLean, toActivityResponse } from './itinerary.mapper';
import {
  ACTIVITY_IMAGE_DIR,
  MAX_IMAGES_PER_ACTIVITY,
  removeImageFile,
  saveImage,
} from './utils/image-storage.util';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    private readonly itinerariesService: ItinerariesService,
    private readonly uploadsService: UploadsService,
  ) {}

  // ───────────── helpers ─────────────

  // Finds the activity and proves the user owns its itinerary (404 otherwise)
  private async loadOwnedActivity(
    id: Types.ObjectId,
    userId: string,
  ): Promise<ActivityLean> {
    const activity = await this.activityModel.findById(id).lean();
    if (!activity) {
      throw new NotFoundException('Activity not found');
    }
    await this.itinerariesService.getOwned(
      String(activity.itineraryId),
      userId,
    );
    return activity as unknown as ActivityLean;
  }

  private async getById(id: Types.ObjectId) {
    const activity = await this.activityModel.findById(id).lean();
    if (!activity) {
      throw new NotFoundException('Activity not found');
    }
    return toActivityResponse(activity as unknown as ActivityLean);
  }

  private assertTimeOrder(start?: string, end?: string): void {
    // "HH:mm" strings compare correctly as text. Activities cannot cross midnight.
    if (start && end && end <= start) {
      throw new BadRequestException('endTime must be after startTime');
    }
  }

  // ───────────── ITN-10 ─────────────

  async create(
    itineraryId: Types.ObjectId,
    dayId: Types.ObjectId,
    userId: string,
    dto: CreateActivityDto,
  ) {
    const it = await this.itinerariesService.getOwned(
      String(itineraryId),
      userId,
    );
    if (!it.days.some((d: any) => String(d._id) === String(dayId))) {
      throw new NotFoundException('Day not found in this itinerary');
    }
    this.assertTimeOrder(dto.startTime, dto.endTime);

    // New activities go to the end of the day
    const last = await this.activityModel
      .findOne({ itineraryId: it._id, dayId })
      .sort({ order: -1 })
      .select('order')
      .lean();

    const created = await this.activityModel.create({
      itineraryId: it._id,
      dayId,
      title: dto.title,
      description: dto.description,
      startTime: dto.startTime,
      endTime: dto.endTime,
      location: dto.location,
      order: last ? last.order + 1 : 0,
    });
await this.itinerariesService.touch(it._id);

    return toActivityResponse(created.toObject() as unknown as ActivityLean);
  }

  async update(id: Types.ObjectId, userId: string, dto: UpdateActivityDto) {
    const activity = await this.loadOwnedActivity(id, userId);

    const set: Record<string, unknown> = {};
    if (dto.title !== undefined) set.title = dto.title;
    if (dto.description !== undefined) set.description = dto.description;
    if (dto.startTime !== undefined) set.startTime = dto.startTime;
    if (dto.endTime !== undefined) set.endTime = dto.endTime;
    if (dto.location !== undefined) set.location = dto.location;
    if (Object.keys(set).length === 0) {
      throw new BadRequestException('Provide at least one field to update');
    }

    // Check the order using the NEW value if sent, otherwise the stored one
    this.assertTimeOrder(
      dto.startTime ?? activity.startTime,
      dto.endTime ?? activity.endTime,
    );

    await this.activityModel.updateOne({ _id: activity._id }, { $set: set });
    await this.itinerariesService.touch(activity.itineraryId);
    return this.getById(activity._id);
  }

  async remove(id: Types.ObjectId, userId: string) {
    const activity = await this.loadOwnedActivity(id, userId);

    await this.activityModel.deleteOne({ _id: activity._id });
    for (const image of activity.images ?? []) {
      await removeImageFile(ACTIVITY_IMAGE_DIR, image.filename);
    }
    await this.itinerariesService.touch(activity.itineraryId);
    return { message: 'Activity deleted' };
  }

  // ───────────── ITN-12 / GEN-08: images ─────────────

  async addImage(
    id: Types.ObjectId,
    userId: string,
    file: Express.Multer.File,
  ) {
    const activity = await this.loadOwnedActivity(id, userId);

    this.uploadsService.validateImage(file); // M1: JPG/PNG only, max 5 MB
    if ((activity.images?.length ?? 0) >= MAX_IMAGES_PER_ACTIVITY) {
      throw new BadRequestException(
        `An activity can have at most ${MAX_IMAGES_PER_ACTIVITY} images`,
      );
    }

    const saved = await saveImage(file, ACTIVITY_IMAGE_DIR);

    // Guard condition: only update if the images list still has a free slot.
    // This keeps the limit true even if two uploads arrive at the same moment.
    const filter: Record<string, any> = {
      _id: activity._id,
      [`images.${MAX_IMAGES_PER_ACTIVITY - 1}`]: { $exists: false },
    };
    const update: Record<string, any> = {
      $push: {
        images: {
          _id: new Types.ObjectId(),
          url: saved.url,
          filename: saved.filename,
        },
      },
    };
    const result = await this.activityModel.updateOne(filter, update);

    if (result.matchedCount === 0) {
      await removeImageFile(ACTIVITY_IMAGE_DIR, saved.filename); // do not leave an orphan
      throw new BadRequestException(
        `An activity can have at most ${MAX_IMAGES_PER_ACTIVITY} images`,
      );
    }
await this.itinerariesService.touch(activity.itineraryId);
    return this.getById(activity._id);
  }

  async removeImage(
    id: Types.ObjectId,
    imageId: Types.ObjectId,
    userId: string,
  ) {
    const activity = await this.loadOwnedActivity(id, userId);

    const image = (activity.images ?? []).find(
      (i) => String(i._id) === String(imageId),
    );
    if (!image) {
      throw new NotFoundException('Image not found on this activity');
    }

    await this.activityModel.updateOne(
      { _id: activity._id },
      { $pull: { images: { _id: imageId } } },
    );
    await removeImageFile(ACTIVITY_IMAGE_DIR, image.filename);
await this.itinerariesService.touch(activity.itineraryId);
    return this.getById(activity._id);
  }
}
