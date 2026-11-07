//stub
import { Injectable } from '@nestjs/common';

@Injectable()
export class FlightInventoryService {
  async commitHold(holdData: any): Promise<any> {}
  async releaseHold(holdId: string): Promise<void> {}
  async releaseBooked(bookingId: string): Promise<void> {}
}