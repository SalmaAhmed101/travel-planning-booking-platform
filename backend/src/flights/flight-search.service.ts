// STUB (M1 setup) — owned and implemented by Member 3 (Flights)
import { Injectable } from '@nestjs/common';

@Injectable()
export class FlightSearchService {
  async search(dto: any): Promise<any> {
    return { data: [], page: 1, limit: 10, total: 0, totalPages: 0 };
  }
}