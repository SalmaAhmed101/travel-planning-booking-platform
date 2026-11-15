import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../common/enums/role.enum';
import { AccountStatus } from '../../common/enums/account-status.enum';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { AuthUser } from '../interfaces/auth-user.interface';
import { AUTH_ERRORS } from '../auth.constants';

// Registered globally after JwtAuthGuard. Checks @Roles(...) on the handler or class.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const user: AuthUser | undefined = context.switchToHttp().getRequest().user;
    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'Unauthorized',
        code: AUTH_ERRORS.AUTH_REQUIRED,
        message: 'Authentication required. Please log in.',
      });
    }

    if (
      user.accountStatus !== AccountStatus.ACTIVE ||
      !requiredRoles.includes(user.role)
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: AUTH_ERRORS.FORBIDDEN,
        message: 'You do not have permission to perform this action',
      });
    }
    return true;
  }
}