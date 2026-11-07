//stub
import { Injectable } from '@nestjs/common';

@Injectable()
export class HotelInventoryService {
  async commitHold(holdData: any): Promise<any> {}
  async release(holdId: string): Promise<void> {}
}