import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { ALLOW_PENDING_PASSWORD_CHANGE_KEY } from '../decorators/allow-pending-password-change.decorator';
import { AuthUser } from '../interfaces/auth-user.interface';
import { AUTH_ERRORS } from '../auth.constants';

/**
 * Registered globally (APP_GUARD): every route needs a valid access cookie
 * unless it is marked @Public(). On public routes the user is still attached
 * when a valid cookie is present (optional auth), so services can show
 * hidden content to its author or to admins.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      try {
        await (super.canActivate(context) as Promise<boolean>);
      } catch {
        // guest: no or invalid cookie is fine on a public route
      }
      return true;
    }

    await (super.canActivate(context) as Promise<boolean>);

    const user: AuthUser = context.switchToHttp().getRequest().user;
    const allowedDuringChange = this.reflector.getAllAndOverride<boolean>(
      ALLOW_PENDING_PASSWORD_CHANGE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (user.mustChangePassword && !allowedDuringChange) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: AUTH_ERRORS.PASSWORD_CHANGE_REQUIRED,
        message: 'You must change your temporary password before continuing',
      });
    }
    return true;
  }

  // ACC-10: a clear 401 with a code the frontend uses to redirect to login and back
  handleRequest<TUser = AuthUser>(err: any, user: any, info: any): TUser {
    if (err) throw err;
    if (!user) {
      const expired = info?.name === 'TokenExpiredError';
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'Unauthorized',
        code: expired ? AUTH_ERRORS.TOKEN_EXPIRED : AUTH_ERRORS.AUTH_REQUIRED,
        message: expired
          ? 'Your session token has expired. Refresh it or log in again.'
          : 'Authentication required. Please log in.',
      });
    }
    return user as TUser;
  }
}