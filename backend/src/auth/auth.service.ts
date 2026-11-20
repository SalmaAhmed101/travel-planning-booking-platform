import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import type { CookieOptions, Response } from 'express';
import { Model, Types } from 'mongoose';
import { AccountStatus, Role } from '../common/enums';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { User, UserDocument } from '../users/schemas/user.schema';
import { toPublicUser, UserRecord } from '../users/user.mapper';
import { getAuthConfig } from './auth.config';
import {
  ACCESS_COOKIE,
  AUTH_ERRORS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
} from './auth.constants';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  hashPassword,
  safeEqual,
  sha256,
  verifyPassword,
} from './utils/password.util';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

// ACC-04: where each role lands after login (used by the frontend)
export const ROLE_HOME: Record<Role, string> = {
  [Role.GUEST]: '/',
  [Role.USER]: '/',
  [Role.ADMIN]: '/admin',
  [Role.AIRLINE_MODERATOR]: '/moderator/airline',
  [Role.HOTEL_MODERATOR]: '/moderator/hotel',
};

@Injectable()
export class AuthService {
  private readonly cfg: ReturnType<typeof getAuthConfig>;
  // compared against when the email does not exist, so both cases take the same time
  private dummyHash: Promise<string> | null = null;

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.cfg = getAuthConfig(config);
  }

  // ---------------------------------------------------------------- ACC-01
  async register(dto: RegisterDto) {
    const exists = await this.userModel.exists({ email: dto.email });
    if (exists) {
      throw this.emailTaken();
    }

    try {
      const user = await this.userModel.create({
        fullName: dto.fullName,
        email: dto.email,
        password: await hashPassword(dto.password),
        role: Role.USER, // ACC-18: admins are only seeded, never registered
        accountStatus: AccountStatus.ACTIVE,
        termsAcceptedAt: new Date(),
      });
      return toPublicUser(user.toObject() as UserRecord);
    } catch (err: any) {
      if (err?.code === 11000) throw this.emailTaken(); // concurrent registration
      throw err;
    }
  }

  // ------------------------------------------------------ ACC-04, ACC-05
  async login(dto: LoginDto) {
    const user = await this.userModel
      .findOne({ email: dto.email })
      .select('+password')
      .lean<UserRecord>();

    if (!user) {
      await verifyPassword(dto.password, await this.getDummyHash());
      throw this.invalidCredentials();
    }

    const now = Date.now();
    if (user.lockoutUntil && new Date(user.lockoutUntil).getTime() > now) {
      throw this.locked(new Date(user.lockoutUntil).getTime() - now);
    }

    const passwordOk = await verifyPassword(dto.password, user.password);
    if (!passwordOk) {
      // atomic increment, so parallel wrong attempts are all counted
      await this.userModel.updateOne(
        { _id: user._id },
        { $inc: { failedLoginAttempts: 1 } },
      );
      const updated = await this.userModel
        .findById(user._id)
        .select('failedLoginAttempts')
        .lean<Pick<UserRecord, 'failedLoginAttempts'>>();

      if (
        (updated?.failedLoginAttempts ?? 0) >= APP_CONSTANTS.LOCKOUT_ATTEMPTS
      ) {
        const lockMs = APP_CONSTANTS.LOCKOUT_MINUTES * 60 * 1000;
        await this.userModel.updateOne(
          { _id: user._id },
          { failedLoginAttempts: 0, lockoutUntil: new Date(now + lockMs) },
        );
        throw this.locked(lockMs);
      }
      throw this.invalidCredentials();
    }

    // status is revealed only after a correct password
    if (user.accountStatus === AccountStatus.SUSPENDED) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: AUTH_ERRORS.ACCOUNT_SUSPENDED,
        message: 'Your account has been suspended. Please contact support.',
      });
    }
    if (user.accountStatus === AccountStatus.DEACTIVATED) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: AUTH_ERRORS.ACCOUNT_DEACTIVATED,
        message: 'This account has been deactivated.',
      });
    }

    const tokens = await this.issueTokens(user._id, user.role, {
      newSession: true,
    });
    const fresh = await this.userModel.findById(user._id).lean<UserRecord>();
    return { tokens, body: this.sessionBody(fresh!) };
  }

  // ---------------------------------------------------------------- ACC-08
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.userModel
      .findById(userId)
      .select('+password')
      .lean<UserRecord>();
    if (!user) throw new NotFoundException('User not found');

    const currentOk = await verifyPassword(dto.currentPassword, user.password);
    if (!currentOk) {
      // 400 (not 401) so the frontend does not treat it as a logged-out session
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Current password is incorrect',
        details: [
          {
            property: 'currentPassword',
            constraints: { incorrect: 'Current password is incorrect' },
          },
        ],
      });
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'New password must be different from the current password',
        details: [
          {
            property: 'newPassword',
            constraints: {
              different:
                'New password must be different from the current password',
            },
          },
        ],
      });
    }

    await this.userModel.updateOne(
      { _id: user._id },
      {
        password: await hashPassword(dto.newPassword),
        mustChangePassword: false,
      },
    );
    return { message: 'Password changed successfully' };
  }

  // ---------------------------------------------------------------- ACC-19
  async me(userId: string) {
    const user = await this.userModel.findById(userId).lean<UserRecord>();
    if (!user) throw new NotFoundException('User not found');
    return this.sessionBody(user);
  }

  // ---------------------------------------------------------------- ACC-06
  // Rotates the refresh token: the old one stops working once it is used.
  async refresh(refreshToken: string | undefined): Promise<AuthTokens> {
    if (!refreshToken) throw this.refreshInvalid();

    let payload: { sub?: string; typ?: string };
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: this.cfg.refreshSecret,
      });
    } catch {
      throw this.refreshInvalid();
    }
    if (
      payload.typ !== 'refresh' ||
      !payload.sub ||
      !Types.ObjectId.isValid(payload.sub)
    ) {
      throw this.refreshInvalid();
    }

    const user = await this.userModel
      .findById(payload.sub)
      .select('+refreshTokenHash')
      .lean<UserRecord>();
    if (
      !user ||
      !user.refreshTokenHash ||
      !safeEqual(user.refreshTokenHash, sha256(refreshToken))
    ) {
      throw this.refreshInvalid();
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      await this.revoke(user._id);
      throw this.refreshInvalid();
    }

    const idleLimitMs = APP_CONSTANTS.SESSION_IDLE_MINUTES * 60 * 1000;
    const last = user.lastActivityAt
      ? new Date(user.lastActivityAt).getTime()
      : 0;
    if (Date.now() - last > idleLimitMs) {
      await this.revoke(user._id);
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'Unauthorized',
        code: AUTH_ERRORS.SESSION_EXPIRED,
        message:
          'Your session expired after 30 minutes of inactivity. Please log in again.',
      });
    }

    return this.issueTokens(user._id, user.role, { newSession: false });
  }

  // ACC-06: revoke the refresh token on the server; the controller clears the cookies
  async logout(
    refreshToken: string | undefined,
    currentUserId?: string,
  ): Promise<void> {
    let userId = currentUserId;
    if (!userId && refreshToken) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sub?: string }>(
          refreshToken,
          {
            secret: this.cfg.refreshSecret,
            ignoreExpiration: true,
          },
        );
        userId = payload.sub;
      } catch {
        // invalid token: nothing to revoke
      }
    }
    if (userId && Types.ObjectId.isValid(userId)) {
      await this.revoke(new Types.ObjectId(userId));
    }
  }

  async revoke(userId: Types.ObjectId): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { refreshTokenHash: null });
  }

  // ------------------------------------------------------------- tokens
  // Issues a new access + refresh pair and stores the refresh hash (rotation).
  async issueTokens(
    userId: Types.ObjectId,
    role: Role,
    opts: { newSession: boolean },
  ): Promise<AuthTokens> {
    const sub = String(userId);
    const accessToken = await this.jwtService.signAsync(
      { sub, role, typ: 'access' },
      { secret: this.cfg.accessSecret, expiresIn: this.cfg.accessTtlSeconds },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub, typ: 'refresh', jti: randomUUID() },
      { secret: this.cfg.refreshSecret, expiresIn: this.cfg.refreshTtlSeconds },
    );

    const update: Record<string, unknown> = {
      refreshTokenHash: sha256(refreshToken),
    };
    if (opts.newSession) {
      const now = new Date();
      Object.assign(update, {
        failedLoginAttempts: 0,
        lockoutUntil: null,
        lastLoginAt: now,
        lastActivityAt: now,
      });
    }
    await this.userModel.updateOne({ _id: userId }, update);
    return { accessToken, refreshToken };
  }

  // ACC-19: tokens only ever travel in httpOnly cookies
  setAuthCookies(res: Response, tokens: AuthTokens): void {
    res.cookie(ACCESS_COOKIE, tokens.accessToken, {
      ...this.baseCookie(),
      path: '/',
      maxAge: this.cfg.accessTtlSeconds * 1000,
    });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.baseCookie(),
      path: REFRESH_COOKIE_PATH,
      maxAge: this.cfg.refreshTtlSeconds * 1000,
    });
  }

  clearAuthCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE, { ...this.baseCookie(), path: '/' });
    res.clearCookie(REFRESH_COOKIE, {
      ...this.baseCookie(),
      path: REFRESH_COOKIE_PATH,
    });
  }

  // ------------------------------------------------------------ helpers
  private sessionBody(user: UserRecord) {
    return { user: toPublicUser(user), homePath: ROLE_HOME[user.role] ?? '/' };
  }

  private baseCookie(): CookieOptions {
    return { httpOnly: true, secure: this.cfg.cookieSecure, sameSite: 'lax' };
  }

  private getDummyHash(): Promise<string> {
    if (!this.dummyHash) this.dummyHash = hashPassword(randomUUID());
    return this.dummyHash;
  }

  private emailTaken() {
    return new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: 'This email is already registered',
    });
  }

  private invalidCredentials() {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'Unauthorized',
      code: AUTH_ERRORS.INVALID_CREDENTIALS,
      message: 'Invalid email or password',
    });
  }

  private refreshInvalid() {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'Unauthorized',
      code: AUTH_ERRORS.REFRESH_INVALID,
      message: 'Your session is no longer valid. Please log in again.',
    });
  }

  private locked(remainingMs: number) {
    const minutes = Math.max(1, Math.ceil(remainingMs / 60000));
    return new HttpException(
      {
        statusCode: HttpStatus.LOCKED,
        error: 'Locked',
        code: AUTH_ERRORS.ACCOUNT_LOCKED,
        message: `Too many failed login attempts. Your account is locked for ${minutes} more minute(s).`,
        retryAfterMinutes: minutes,
      },
      HttpStatus.LOCKED,
    );
  }
}
