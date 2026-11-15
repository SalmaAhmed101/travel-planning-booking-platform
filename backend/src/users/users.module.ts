import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema';
import { UsersService } from './users.service';
import { AdminSeederService } from './admin-seeder.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [UsersService, AdminSeederService],
  // MongooseModule is exported so auth/ and admin/ (same owner) can use the User model
  exports: [UsersService, MongooseModule],
})
export class UsersModule {}