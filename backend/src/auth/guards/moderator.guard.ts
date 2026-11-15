import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MODERATOR_OF_KEY } from '../../common/decorators/moderator-of.decorator';
import { AuthUser } from '../interfaces/auth-user.interface';
import { assertModeratorOf } from '../utils/moderator.util';
import { AUTH_ERRORS } from '../auth.constants';

/**
 * Registered globally after RolesGuard. Enforces @ModeratorOf('hotel' | 'airline'):
 * the route's provider id (:hotelId / :airlineId, otherwise :id) must be the
 * provider the moderator is linked to. Admins pass. Use it only on routes whose
 * :id is the hotel/airline id; otherwise call assertModeratorOf() in the service.
 */
@Injectable()
export class ModeratorGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const providerType = this.reflector.getAllAndOverride<'airline' | 'hotel'>(
      MODERATOR_OF_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!providerType) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthUser | undefined = request.user;
    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'Unauthorized',
        code: AUTH_ERRORS.AUTH_REQUIRED,
        message: 'Authentication required. Please log in.',
      });
    }

    const providerId =
      request.params?.[`${providerType}Id`] ?? request.params?.id;
    assertModeratorOf(user, providerType, providerId);
    return true;
  }
}