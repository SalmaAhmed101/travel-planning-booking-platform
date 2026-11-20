import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module';
import { ItinerariesModule } from '../itineraries/itineraries.module';
import { PostsModule } from '../posts/posts.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { ContentTargetsService } from './content-targets.service';
import { ModerationService } from './moderation.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { Report, ReportSchema } from './schemas/report.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Report.name, schema: ReportSchema }]),
    PostsModule,
    ReviewsModule,
    ItinerariesModule,
    AuditModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, ContentTargetsService, ModerationService],
  exports: [ReportsService],
})
export class ReportsModule {}