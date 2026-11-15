import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument } from './schemas/user.schema';
import { Role, AccountStatus } from '../common/enums';

@Injectable()
export class AdminSeederService implements OnModuleInit {
  private readonly logger = new Logger(AdminSeederService.name);

  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async onModuleInit() {
    await this.seedAdminAccount();
  }

  private async seedAdminAccount() {
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@travelplatform.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
    const adminName = process.env.ADMIN_NAME || 'System Administrator';

    const existingAdmin = await this.userModel.findOne({ role: Role.ADMIN });
    if (existingAdmin) {
      this.logger.log('Admin account already exists. Skipping seeding.');
      return;
    }

    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    await this.userModel.create({
      email: adminEmail.toLowerCase(),
      password: hashedPassword,
      fullName: adminName,
      role: Role.ADMIN,
      accountStatus: AccountStatus.ACTIVE,
    });

    this.logger.log(`Default admin account successfully seeded: ${adminEmail}`);
  }
}