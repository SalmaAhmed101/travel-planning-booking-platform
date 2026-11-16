import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AccountStatus, ProviderType, Role } from '../common/enums';
import { User, UserDocument } from '../users/schemas/user.schema';
import { toPublicUser, UserRecord } from '../users/user.mapper';
import { hashPassword } from '../auth/utils/password.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AuditService } from '../audit/audit.service';
import { HotelsService } from '../hotels/hotels.service';
import { AirlinesService } from '../airlines/airlines.service';
import { CreateModeratorDto } from './dto/create-moderator.dto';
import { ADMIN_AUDIT } from './admin.constants';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly auditService: AuditService,
    private readonly hotelsService: HotelsService,
    private readonly airlinesService: AirlinesService,
  ) {}

  // ---------------------------------------------------------------- ACC-13
  async createModerator(admin: AuthUser, dto: CreateModeratorDto) {
    const providerType =
      dto.role === Role.HOTEL_MODERATOR
        ? ProviderType.HOTEL
        : ProviderType.AIRLINE;
    const providerId = new Types.ObjectId(dto.providerId);
    const provider = await this.findProvider(providerType, providerId);

    if (await this.userModel.exists({ email: dto.email })) {
      throw new ConflictException('This email is already registered');
    }

    let created: UserDocument;
    try {
      created = await this.userModel.create({
        fullName: dto.fullName,
        email: dto.email,
        password: await hashPassword(dto.temporaryPassword),
        role: dto.role,
        accountStatus: AccountStatus.ACTIVE,
        providerType,
        providerId, // linked to exactly one hotel or airline
        mustChangePassword: true, // must change it on first login
      });
    } catch (err: any) {
      if (err?.code === 11000)
        throw new ConflictException('This email is already registered');
      throw err;
    }

    await this.audit(
      admin,
      ADMIN_AUDIT.MODERATOR_CREATED,
      'User',
      created._id as Types.ObjectId,
      {
        role: dto.role,
        providerType,
        providerId: dto.providerId,
        providerName: provider?.name ?? null,
      },
    );
    return toPublicUser(created.toObject() as UserRecord);
  }

  // --------------------------------------------------------------- ACC-07a
  async resetPassword(
    admin: AuthUser,
    targetId: Types.ObjectId,
    temporaryPassword: string,
  ) {
    const target = await this.findManageableAccount(targetId);

    await this.userModel.updateOne(
      { _id: targetId },
      {
        password: await hashPassword(temporaryPassword),
        mustChangePassword: true, // must set a new password at next login
        failedLoginAttempts: 0,
        lockoutUntil: null,
        refreshTokenHash: null, // ends the account's current session
      },
    );

    // never write the password itself to the audit log
    await this.audit(admin, ADMIN_AUDIT.PASSWORD_RESET, 'User', targetId, {
      role: target.role,
    });
    return {
      message:
        'Temporary password set. The account must choose a new password at next login.',
    };
  }

  // ------------------------------------------------------------- helpers
  // 404 when the hotel/airline does not exist. HotelsService.findOne throws;
  // AirlinesService.findOne returns null until Member 3 implements airlines.
  private async findProvider(
    type: ProviderType,
    id: Types.ObjectId,
  ): Promise<{ name?: string }> {
    if (type === ProviderType.HOTEL) {
      return this.hotelsService.findOne(id);
    }
    const airline = await this.airlinesService.findOne(String(id));
    if (!airline) throw new NotFoundException('Airline not found');
    return airline;
  }

  // Users and moderators can be managed; other admins cannot.
  private async findManageableAccount(
    targetId: Types.ObjectId,
  ): Promise<UserRecord> {
    const target = await this.userModel.findById(targetId).lean<UserRecord>();
    if (!target) throw new NotFoundException('Account not found');
    if (target.role === Role.ADMIN) {
      throw new ForbiddenException(
        'Admin accounts cannot be managed through this endpoint',
      );
    }
    return target;
  }

  // GEN-07: the action already happened, so a logging failure is reported, not thrown
  private async audit(
    admin: AuthUser,
    action: string,
    targetEntity: string,
    targetId: Types.ObjectId | string,
    metadata?: Record<string, unknown>,
  ) {
    try {
      await this.auditService.logAction(
        admin.id,
        action,
        targetEntity,
        String(targetId),
        metadata,
      );
    } catch (err) {
      this.logger.error(
        `Audit log failed for ${action} on ${targetEntity} ${targetId}`,
        err as Error,
      );
    }
  }
}