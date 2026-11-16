import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { toPublicUser, UserRecord } from './user.mapper';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { BookingsService } from '../bookings/bookings.service';
import { AccountStatus } from '../common/enums';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private readonly referenceDataService: ReferenceDataService,
    private readonly bookingsService: BookingsService,
  ) {}

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() }).exec();
  }

  // ACC-11: a user only ever reads their own profile through /users/me
  async getProfile(userId: string) {
    const user = await this.userModel.findById(userId).lean<UserRecord>();
    if (!user) throw new NotFoundException('User not found');
    return toPublicUser(user);
  }

  // ACC-09: saves only if every provided field is valid
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const update: Partial<
      Pick<User, 'fullName' | 'phone' | 'preferredCurrency'>
    > = {};
    if (dto.fullName !== undefined) update.fullName = dto.fullName;
    if (dto.phone !== undefined) update.phone = dto.phone;
    if (dto.preferredCurrency !== undefined) {
      const supported: string[] =
        await this.referenceDataService.getCurrencies();
      if (!supported.includes(dto.preferredCurrency)) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'Bad Request',
          message: 'Validation failed',
          details: [
            {
              property: 'preferredCurrency',
              constraints: {
                isSupported: `Currency must be one of: ${supported.join(', ')}`,
              },
            },
          ],
        });
      }
      update.preferredCurrency = dto.preferredCurrency;
    }

    if (Object.keys(update).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    await this.userModel.updateOne({ _id: userId }, update, {
      runValidators: true,
    });
    return this.getProfile(userId);
  }

  // ACC-12: the user deactivates their own account (the frontend asks for confirmation first)
  async deactivateSelf(userId: string): Promise<{ message: string }> {
    if (await this.bookingsService.hasUpcomingConfirmed(userId)) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        code: 'UPCOMING_BOOKINGS',
        message:
          'You cannot deactivate your account while you have upcoming confirmed bookings. Cancel them or wait until they are completed.',
      });
    }

    const result = await this.userModel.updateOne(
      { _id: userId, accountStatus: AccountStatus.ACTIVE },
      {
        accountStatus: AccountStatus.DEACTIVATED,
        deactivatedAt: new Date(),
        refreshTokenHash: null, // ends the session everywhere
      },
    );
    if (result.matchedCount === 0) {
      throw new NotFoundException('User not found');
    }
    return { message: 'Your account has been deactivated' };
  }
}