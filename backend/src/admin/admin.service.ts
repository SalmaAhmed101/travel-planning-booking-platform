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
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { paginate } from '../common/utils/paginate.util';
import { User, UserDocument } from '../users/schemas/user.schema';
import { toPublicUser, UserRecord } from '../users/user.mapper';
import { hashPassword } from '../auth/utils/password.util';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AuditService } from '../audit/audit.service';
import { HotelsService } from '../hotels/hotels.service';
import { AirlinesService } from '../airlines/airlines.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateModeratorDto } from './dto/create-moderator.dto';
import { AdminAccountsQueryDto } from './dto/admin-accounts-query.dto';
import {
  ADMIN_AUDIT,
  ADMIN_NOTIFICATIONS,
  escapeRegex,
} from './admin.constants';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly auditService: AuditService,
    private readonly hotelsService: HotelsService,
    private readonly airlinesService: AirlinesService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- ACC-14
  async listAccounts(query: AdminAccountsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = APP_CONSTANTS.PAGE_SIZE;

    const filter: Record<string, unknown> = {};
    if (query.role) filter.role = query.role;
    if (query.status) filter.accountStatus = query.status;
    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ fullName: pattern }, { email: pattern }];
    }

    const [items, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<UserRecord[]>(),
      this.userModel.countDocuments(filter),
    ]);

    return paginate(items.map(toPublicUser), total, page, pageSize);
  }

  // ------------------------------------------------------- ACC-15, ACC-16
  async suspendAccount(
    admin: AuthUser,
    targetId: Types.ObjectId,
    reason?: string,
  ) {
    const target = await this.findManageableAccount(targetId);
    if (target.accountStatus !== AccountStatus.ACTIVE) {
      throw new ConflictException(
        target.accountStatus === AccountStatus.SUSPENDED
          ? 'Account is already suspended'
          : 'A deactivated account cannot be suspended',
      );
    }

    // conditional update so two admins cannot suspend twice
    const result = await this.userModel.updateOne(
      { _id: targetId, accountStatus: AccountStatus.ACTIVE },
      {
        accountStatus: AccountStatus.SUSPENDED,
        suspendedAt: new Date(),
        refreshTokenHash: null, // the next request of the suspended account fails
      },
    );
    if (result.modifiedCount === 0)
      throw new ConflictException('Account is already suspended');

    await this.audit(admin, ADMIN_AUDIT.ACCOUNT_SUSPENDED, 'User', targetId, {
      role: target.role,
      reason: reason ?? null,
    });
    await this.notify(
      [String(targetId)],
      ADMIN_NOTIFICATIONS.ACCOUNT_SUSPENDED,
      {
        message: 'Your account has been suspended by an administrator.',
        reason: reason ?? null,
      },
    );
    return this.publicAccount(targetId);
  }

  async reactivateAccount(admin: AuthUser, targetId: Types.ObjectId) {
    const target = await this.findManageableAccount(targetId);
    if (target.accountStatus !== AccountStatus.SUSPENDED) {
      throw new ConflictException(
        target.accountStatus === AccountStatus.ACTIVE
          ? 'Account is already active'
          : 'Only suspended accounts can be reactivated',
      );
    }

    const result = await this.userModel.updateOne(
      { _id: targetId, accountStatus: AccountStatus.SUSPENDED },
      {
        accountStatus: AccountStatus.ACTIVE,
        suspendedAt: null,
        failedLoginAttempts: 0,
        lockoutUntil: null,
      },
    );
    if (result.modifiedCount === 0)
      throw new ConflictException('Account is already active');

    await this.audit(admin, ADMIN_AUDIT.ACCOUNT_REACTIVATED, 'User', targetId, {
      role: target.role,
    });
    await this.notify(
      [String(targetId)],
      ADMIN_NOTIFICATIONS.ACCOUNT_REACTIVATED,
      { message: 'Your account has been reactivated.' },
    );
    return this.publicAccount(targetId);
  }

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

  private async publicAccount(id: Types.ObjectId) {
    const user = await this.userModel.findById(id).lean<UserRecord>();
    return toPublicUser(user!);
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

  // GEN-01: one failing notification must not undo the admin action
  private async notify(
    userIds: string[],
    type: string,
    payload: Record<string, unknown>,
  ) {
    const unique = [...new Set(userIds)];
    const results = await Promise.allSettled(
      unique.map((id) => this.notificationsService.notify(id, type, payload)),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0)
      this.logger.warn(`${failed} ${type} notification(s) failed`);
    return unique.length;
  }
}