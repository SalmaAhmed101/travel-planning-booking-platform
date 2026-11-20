import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingsService } from '../bookings/bookings.service';

// GEN-11: Only runs on Member 5's machine when RUN_SCHEDULERS=true
@Injectable()
export class SchedulerService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerService.name);
  private expiring = false;
  private completing = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly bookingsService: BookingsService,
  ) {}

  private isEnabled(): boolean {
    return this.configService.get<string>('RUN_SCHEDULERS') === 'true';
  }

  onModuleInit(): void {
    if (this.isEnabled()) {
      this.logger.log(
        'Booking lifecycle schedulers ENABLED (RUN_SCHEDULERS=true)',
      );
    } else {
      this.logger.log(
        'Booking lifecycle schedulers DISABLED (set RUN_SCHEDULERS=true on Member 5 machine to enable)',
      );
    }
  }

  // Runs every minute to expire unpaid holds older than 10 minutes
  @Cron(CronExpression.EVERY_MINUTE)
  async handlePendingHoldExpiry(): Promise<void> {
    if (!this.isEnabled() || this.expiring) return;

    this.expiring = true;
    try {
      const result = await this.bookingsService.expirePendingBookings();
      if (result.expiredFlights > 0 || result.expiredHotels > 0) {
        this.logger.log(
          `Expired holds -> flights: ${result.expiredFlights}, hotels: ${result.expiredHotels}`,
        );
      }
    } catch (err: any) {
      this.logger.error(`Hold expiry cron failed: ${err?.message}`);
    } finally {
      this.expiring = false;
    }
  }

  // Runs every 10 minutes to transition past CONFIRMED bookings to COMPLETED
  @Cron(CronExpression.EVERY_10_MINUTES)
  async handlePastBookingCompletion(): Promise<void> {
    if (!this.isEnabled() || this.completing) return;

    this.completing = true;
    try {
      const result = await this.bookingsService.completePastBookings();
      if (result.completedFlights > 0 || result.completedHotels > 0) {
        this.logger.log(
          `Completed past bookings -> flights: ${result.completedFlights}, hotels: ${result.completedHotels}`,
        );
      }
    } catch (err: any) {
      this.logger.error(`Booking completion cron failed: ${err?.message}`);
    } finally {
      this.completing = false;
    }
  }
}
