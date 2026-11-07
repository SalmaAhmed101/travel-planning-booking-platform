//stub
import { Injectable } from '@nestjs/common';

@Injectable()
export class PoliciesService {
  async getFor(type: 'airline' | 'hotel', providerId: string): Promise<any> {}
  async computeRefund(tiers: any[], daysLeft: number, amount: number): Promise<number> { return 0; }
}