import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { Model, Types } from 'mongoose';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AccountStatus } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';
import { User, UserDocument } from '../../users/schemas/user.schema';
import { toAuthUser, UserRecord } from '../../users/user.mapper';
import { AuthUser } from '../interfaces/auth-user.interface';
import { getAuthConfig } from '../auth.config';
import { ACCESS_COOKIE, AUTH_ERRORS } from '../auth.constants';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  typ: 'access';
}

// only write lastActivityAt once a minute to avoid a DB write on every request
const ACTIVITY_WRITE_INTERVAL_MS = 60 * 1000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // ACC-19: httpOnly cookie set at login
        (req: Request) => req?.cookies?.[ACCESS_COOKIE] ?? null,
        // fallback for API tools; the app itself never exposes tokens to JavaScript
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: getAuthConfig(config).accessSecret,
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    if (payload?.typ !== 'access' || !Types.ObjectId.isValid(payload.sub)) {
      throw this.unauthorized(
        AUTH_ERRORS.AUTH_REQUIRED,
        'Invalid session. Please log in.',
      );
    }

    const user = await this.userModel.findById(payload.sub).lean<UserRecord>();
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw this.unauthorized(
        AUTH_ERRORS.ACCOUNT_INACTIVE,
        'Your session is no longer valid. Please log in.',
      );
    }

    // ACC-06: 30 minutes without an authenticated request ends the session
    const now = Date.now();
    const idleLimitMs = APP_CONSTANTS.SESSION_IDLE_MINUTES * 60 * 1000;
    const last = user.lastActivityAt
      ? new Date(user.lastActivityAt).getTime()
      : null;
    if (last !== null && now - last > idleLimitMs) {
      await this.userModel.updateOne(
        { _id: user._id },
        { refreshTokenHash: null },
      );
      throw this.unauthorized(
        AUTH_ERRORS.SESSION_EXPIRED,
        'Your session expired after 30 minutes of inactivity. Please log in again.',
      );
    }
    if (last === null || now - last > ACTIVITY_WRITE_INTERVAL_MS) {
      await this.userModel.updateOne(
        { _id: user._id },
        { lastActivityAt: new Date(now) },
      );
    }

    return toAuthUser(user);
  }

  private unauthorized(code: string, message: string) {
    return new UnauthorizedException({
      statusCode: 401,
      error: 'Unauthorized',
      code,
      message,
    });
  }
}