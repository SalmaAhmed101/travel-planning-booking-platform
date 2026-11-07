//stub
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationsService {
  async notify(userId: string, type: string, payload: any): Promise<void> {}
}
