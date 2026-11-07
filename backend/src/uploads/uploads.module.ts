import { Module } from '@nestjs/common';
import { UploadsService } from './uploads.service';

@Module({
  providers: [UploadsService],
  exports: [UploadsService], //Makes it accessible to all other modules
})
export class UploadsModule {}

