import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { paginate } from '../common/utils/paginate.util';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import {
  Notification,
  NotificationDocument,
} from './schemas/notification.schema';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  /**
   * Contract used by every module (GEN-01). Never throws: a failed
   * notification must not break the caller's booking/cancellation flow.
   */
  async notify(
    userId: string,
    type: string,
    payload: Record<string, any> = {},
  ): Promise<void> {
    try {
      const id = String(userId);
      if (!Types.ObjectId.isValid(id)) {
        this.logger.warn(`notify() skipped: invalid userId "${id}"`);
        return;
      }
      await this.notificationModel.create({
        userId: new Types.ObjectId(id),
        type,
        message:
          typeof payload?.message === 'string' && payload.message.trim()
            ? payload.message
            : this.humanize(type),
        payload,
      });
    } catch (err) {
      this.logger.error(
        `notify() failed for type "${type}": ${(err as Error).message}`,
      );
    }
  }

  async list(userId: string, query: ListNotificationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    const filter: Record<string, any> = {
      userId: new Types.ObjectId(userId),
    };
    if (query.unreadOnly) filter.isRead = false;

    const [items, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.notificationModel.countDocuments(filter),
    ]);

    return paginate(items, total, page, pageSize);
  }

  async unreadCount(userId: string) {
    const count = await this.notificationModel.countDocuments({
      userId: new Types.ObjectId(userId),
      isRead: false,
    });
    return { count };
  }

  async markRead(userId: string, notificationId: Types.ObjectId) {
    // filtering by userId means a user can only touch their own notifications
    const notification = await this.notificationModel.findOne({
      _id: notificationId,
      userId: new Types.ObjectId(userId),
    });
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }
    return notification;
  }

  // BOOKING_CONFIRMED -> "Booking confirmed"
  private humanize(type: string): string {
    const text = String(type).replace(/_/g, ' ').toLowerCase().trim();
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
