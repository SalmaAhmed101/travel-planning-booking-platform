// STUB (M1 setup) — owned and implemented by Member 7 (Community, Moderation & Notifications)
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationsService {
  async notify(
    userId: string,
    type: string,
    payload: Record<string, any> = {},
  ): Promise<void> {}
}