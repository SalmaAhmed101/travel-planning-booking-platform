import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { AdminSeederService } from './admin-seeder.service';
import { ReferenceDataModule } from '../reference-data/reference-data.module';
import { BookingsModule } from '../bookings/bookings.module';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    ReferenceDataModule,
    BookingsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, AdminSeederService],
  // MongooseModule is exported so auth/ and admin/ (same owner) can use the User model
  exports: [UsersService, MongooseModule],
})
export class UsersModule {}