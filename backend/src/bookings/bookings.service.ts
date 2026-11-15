// STUB (M1 setup) — owned and implemented by Member 5 (Bookings, Payments & Policies)
import { Injectable } from '@nestjs/common';

@Injectable()
export class BookingsService {
  async hasUpcomingConfirmed(userId: string): Promise<boolean> {
    return false;
  }

  async isCompletedReservation(userId: string, bookingId: string): Promise<boolean> {
    return false;
  }

  async findForAdmin(query: any): Promise<any> {
    return { data: [], page: 1, limit: 10, total: 0, totalPages: 0 };
  }

  async findForUser(userId: string, query: any): Promise<any> {
    return { data: [], page: 1, limit: 10, total: 0, totalPages: 0 };
  }

  async findUserIdsWithConfirmedBookings(
    providerType: 'airline' | 'hotel',
    providerId: string,
  ): Promise<string[]> {
    return [];
  }
}