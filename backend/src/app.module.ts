import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as path from 'path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ReferenceDataModule } from './reference-data/reference-data.module';
import { AuditModule } from './audit/audit.module';
import { UploadsModule } from './uploads/uploads.module';
import { MailModule } from './mail/mail.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { AirlinesModule } from './airlines/airlines.module';
import { FlightsModule } from './flights/flights.module';
import { FlightHoldsModule } from './flight-holds/flight-holds.module';
import { HotelsModule } from './hotels/hotels.module';
import { RoomsModule } from './rooms/rooms.module';
import { HotelHoldsModule } from './hotel-holds/hotel-holds.module';
import { PoliciesModule } from './policies/policies.module';
import { BookingsModule } from './bookings/bookings.module';
import { PaymentsModule } from './payments/payments.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ItinerariesModule } from './itineraries/itineraries.module';
import { ExchangeRatesModule } from './exchange-rates/exchange-rates.module';
import { PostsModule } from './posts/posts.module';
import { ReviewsModule } from './reviews/reviews.module';
import { ReportsModule } from './reports/reports.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ItineraryExportModule } from './itinerary-export/itinerary-export.module';
import { FavouritesModule } from './favourites/favourites.module';


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '../.env'),
      ],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_URI'),
      }),
      inject: [ConfigService],
    }),
    ReferenceDataModule,
    AuditModule,
    UploadsModule,
    MailModule,
    AuthModule,
    UsersModule,
    AdminModule,
    AirlinesModule,
    FlightsModule,
    FlightHoldsModule,
    HotelsModule,
    RoomsModule,
    HotelHoldsModule,
    PoliciesModule,
    BookingsModule,
    PaymentsModule,
    SchedulerModule,
    AnalyticsModule,
    ItinerariesModule,
    ExchangeRatesModule,
    PostsModule,
    ReviewsModule,
    ReportsModule,
    NotificationsModule,
    ItineraryExportModule,
    FavouritesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}