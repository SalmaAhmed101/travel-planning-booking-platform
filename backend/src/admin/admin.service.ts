import {
  BadRequestException,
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
import { BookingsService } from '../bookings/bookings.service';
import { CreateModeratorDto } from './dto/create-moderator.dto';
import { AdminAccountsQueryDto } from './dto/admin-accounts-query.dto';
import { AdminBookingsQueryDto } from './dto/admin-bookings-query.dto';
import { AdminProvidersQueryDto } from './dto/admin-providers-query.dto';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Airline } from '../airlines/schemas/airline.schema';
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
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    private readonly auditService: AuditService,
    private readonly hotelsService: HotelsService,
    private readonly airlinesService: AirlinesService,
    private readonly notificationsService: NotificationsService,
    private readonly bookingsService: BookingsService,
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

  // ------------------------------------------------------- ACC-15, ACC-13
  // Hotels and airlines for /admin/providers and the "new moderator" picker.
  async listProviders(query: AdminProvidersQueryDto) {
    const page = query.page ?? 1;
    const pageSize = APP_CONSTANTS.PAGE_SIZE;

    const filter: Record<string, unknown> = {};
    if (query.search) {
      filter.name = new RegExp(escapeRegex(query.search), 'i');
    }
    if (query.status) {
      // isActive missing on old documents counts as active
      filter.isActive = query.status === 'active' ? { $ne: false } : false;
    }

    const types = query.type
      ? [query.type]
      : [ProviderType.HOTEL, ProviderType.AIRLINE];
    // one type: skip/limit in the database; both: take enough of each, merge by name
    const single = types.length === 1;
    const results = await Promise.all(
      types.map(async (type) => {
        const model: Model<any> =
          type === ProviderType.HOTEL ? this.hotelModel : this.airlineModel;
        const [docs, total] = await Promise.all([
          model
            .find(filter)
            .sort({ name: 1, _id: 1 })
            .skip(single ? (page - 1) * pageSize : 0)
            .limit(single ? pageSize : page * pageSize)
            .lean<ProviderRecord[]>(),
          model.countDocuments(filter),
        ]);
        return { docs: docs.map((d) => toProviderRow(type, d)), total };
      }),
    );

    let items = results.flatMap((r) => r.docs);
    if (!single) {
      items = items
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
            a.id.localeCompare(b.id),
        )
        .slice((page - 1) * pageSize, page * pageSize);
    }
    const total = results.reduce((sum, r) => sum + r.total, 0);

    // how many moderators are linked to each provider on this page
    const counts = await this.userModel.aggregate<{
      _id: Types.ObjectId;
      n: number;
    }>([
      {
        $match: {
          providerId: { $in: items.map((i) => new Types.ObjectId(i.id)) },
        },
      },
      { $group: { _id: '$providerId', n: { $sum: 1 } } },
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));

    return paginate(
      items.map((i) => ({ ...i, moderatorCount: byId.get(i.id) ?? 0 })),
      total,
      page,
      pageSize,
    );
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

  // ---------------------------------------------------------------- ACC-15
  // Separate from suspending the moderator account: a deactivated provider is hidden from
  // search and cannot be booked (enforced by Members 3/4); Confirmed bookings stay valid.
  async setProviderActive(
    admin: AuthUser,
    type: ProviderType,
    providerId: Types.ObjectId,
    isActive: boolean,
  ) {
    const provider = await this.findProvider(type, providerId);
    const label = type === ProviderType.HOTEL ? 'Hotel' : 'Airline';
    const currentlyActive = provider.isActive !== false;
    if (currentlyActive === isActive) {
      throw new ConflictException(
        `${label} is already ${isActive ? 'active' : 'deactivated'}`,
      );
    }

    if (type === ProviderType.HOTEL) {
      await this.hotelsService.setActive(providerId, isActive);
    } else {
      await this.airlinesService.setActive(String(providerId), isActive);
    }

    // affected parties: the provider's moderators and users with Confirmed bookings
    const moderators = await this.userModel
      .find({ providerType: type, providerId })
      .select('_id')
      .lean<{ _id: Types.ObjectId }[]>();
    const bookers = await this.bookingsService.findUserIdsWithConfirmedBookings(
      type,
      String(providerId),
    );
    const name = provider.name ?? null;
    const notified = await this.notify(
      [...moderators.map((m) => String(m._id)), ...bookers.map(String)],
      isActive
        ? ADMIN_NOTIFICATIONS.PROVIDER_REACTIVATED
        : ADMIN_NOTIFICATIONS.PROVIDER_DEACTIVATED,
      {
        providerType: type,
        providerId: String(providerId),
        providerName: name,
        message: isActive
          ? `${name ?? 'A provider'} is available again.`
          : `${name ?? 'A provider'} has been deactivated. Existing confirmed bookings remain valid.`,
      },
    );

    await this.audit(
      admin,
      isActive
        ? ADMIN_AUDIT.PROVIDER_REACTIVATED
        : ADMIN_AUDIT.PROVIDER_DEACTIVATED,
      label,
      providerId,
      { providerName: name, notified },
    );

    return {
      providerType: type,
      providerId: String(providerId),
      name,
      isActive,
      notifiedUsers: notified,
    };
  }

  // ---------------------------------------------------------------- ACC-17
  // Read-only: the bookings themselves are owned and returned by Member 5.
  async listBookings(query: AdminBookingsQueryDto) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (to && query.to && query.to.length === 10) {
      to.setUTCHours(23, 59, 59, 999); // a plain date means "until the end of that day"
    }
    if (from && to && from > to) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details: [
          {
            property: 'from',
            constraints: { range: '"from" must not be after "to"' },
          },
        ],
      });
    }

    const result = await this.bookingsService.findForAdmin({
      type: query.type,
      status: query.status,
      from,
      to,
      page: query.page ?? 1,
      pageSize: APP_CONSTANTS.PAGE_SIZE,
    });

    // who booked each one (name and email only), for the admin table
    const userIds = [
      ...new Set(
        (result.items as AdminBookingSource[])
          .map((b) => (b.userId ? String(b.userId) : null))
          .filter((id): id is string => !!id && Types.ObjectId.isValid(id)),
      ),
    ];
    const users = userIds.length
      ? await this.userModel
          .find({ _id: { $in: userIds.map((id) => new Types.ObjectId(id)) } })
          .select('fullName email')
          .lean<{ _id: Types.ObjectId; fullName: string; email: string }[]>()
      : [];
    const byId = new Map(users.map((u) => [String(u._id), u]));

    return {
      ...result,
      items: (result.items as AdminBookingSource[]).map((b) =>
        toAdminBookingRow(b, byId.get(String(b.userId)) ?? null),
      ),
    };
  }

  // ------------------------------------------------------------- helpers
  // 404 when the hotel/airline does not exist. HotelsService.findOne throws;
  // AirlinesService.findOne returns null until Member 3 implements airlines.
  private async findProvider(
    type: ProviderType,
    id: Types.ObjectId,
  ): Promise<{ name?: string; isActive?: boolean }> {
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

interface ProviderRecord {
  _id: Types.ObjectId;
  name: string;
  isActive?: boolean;
  code?: string;
  city_id?: string;
  country_code?: string;
  starClass?: number;
}

// Safe view of a hotel or airline for the admin lists
function toProviderRow(type: ProviderType, d: ProviderRecord) {
  return {
    id: String(d._id),
    type,
    name: d.name,
    isActive: d.isActive !== false,
    code: type === ProviderType.AIRLINE ? (d.code ?? null) : null,
    city: type === ProviderType.HOTEL ? (d.city_id ?? null) : null,
    countryCode: type === ProviderType.HOTEL ? (d.country_code ?? null) : null,
    starClass: type === ProviderType.HOTEL ? (d.starClass ?? null) : null,
  };
}

// Fields read from flight and hotel bookings (owned by Member 5) for ACC-17
interface AdminBookingSource {
  _id: Types.ObjectId;
  bookingType: 'FLIGHT' | 'HOTEL';
  bookingReference?: string | null;
  status: string;
  userId?: Types.ObjectId | null;
  totalAmount?: number;
  currency?: string;
  createdAt?: Date;
  airlineName?: string;
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  departureTime?: Date;
  departureTimeZone?: string;
  tripType?: string;
  cabinClass?: string;
  passengers?: unknown[];
  hotelName?: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  rooms?: unknown[];
}

// Read-only summary for the admin: no passenger documents or payment details
function toAdminBookingRow(
  b: AdminBookingSource,
  user: { _id: Types.ObjectId; fullName: string; email: string } | null,
) {
  const flight = b.bookingType === 'FLIGHT';
  return {
    id: String(b._id),
    bookingType: b.bookingType,
    reference: b.bookingReference ?? null,
    status: b.status,
    totalAmount: b.totalAmount ?? 0,
    currency: b.currency ?? null,
    createdAt: b.createdAt ?? null,
    user: user
      ? { id: String(user._id), fullName: user.fullName, email: user.email }
      : null,
    provider: (flight ? b.airlineName : b.hotelName) ?? null,
    flight: flight
      ? {
          flightNumber: b.flightNumber ?? null,
          from: b.departureAirport ?? null,
          to: b.arrivalAirport ?? null,
          departureTime: b.departureTime ?? null,
          departureTimeZone: b.departureTimeZone ?? null,
          tripType: b.tripType ?? null,
          cabinClass: b.cabinClass ?? null,
          passengers: b.passengers?.length ?? 0,
        }
      : null,
    hotel: flight
      ? null
      : {
          checkIn: b.checkIn ?? null,
          checkOut: b.checkOut ?? null,
          nights: b.nights ?? null,
          rooms: b.rooms?.length ?? 0,
        },
  };
}
