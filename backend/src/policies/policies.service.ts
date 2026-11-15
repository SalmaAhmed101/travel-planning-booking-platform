// STUB (M1 setup) — owned and implemented by Member 5 (Bookings, Payments & Policies)
import { Injectable } from '@nestjs/common';

@Injectable()
export class PoliciesService {
  async getFor(type: 'airline' | 'hotel', providerId: string): Promise<any> {}
  async computeRefund(tiers: any[], daysLeft: number, amount: number): Promise<number> { return 0; }
}