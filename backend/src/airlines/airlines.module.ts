import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { AirlineLogoService } from './airline-logo.service';
import { AirlinesController } from './airlines.controller';
import { AirlinesService } from './airlines.service';
import { Airline, AirlineSchema } from './schemas/airline.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Airline.name, schema: AirlineSchema }]),
    UploadsModule,
  ],
  controllers: [AirlinesController],
  providers: [AirlinesService, AirlineLogoService],
  exports: [AirlinesService],
})
export class AirlinesModule {}
