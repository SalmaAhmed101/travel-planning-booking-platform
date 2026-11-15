import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AuditModule } from '../audit/audit.module';
import { HotelsModule } from '../hotels/hotels.module';
import { AirlinesModule } from '../airlines/airlines.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [UsersModule, AuditModule, HotelsModule, AirlinesModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}