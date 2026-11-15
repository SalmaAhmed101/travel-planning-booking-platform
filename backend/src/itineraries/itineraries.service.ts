// STUB (M1 setup) — owned and implemented by Member 6 (Itineraries & Budgets)
import { Injectable } from '@nestjs/common';

@Injectable()
export class ItinerariesService {
  async getPublic(id: string): Promise<any> {
    return null;
  }

  async getOwned(id: string, userId: string): Promise<any> {
    return null;
  }

  async setHidden(id: string, isHidden: boolean): Promise<any> {
    return null;
  }

  async remove(id: string): Promise<void> {}
}