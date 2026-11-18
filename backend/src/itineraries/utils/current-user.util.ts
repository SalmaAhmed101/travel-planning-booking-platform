import { UnauthorizedException } from '@nestjs/common';
import { AuthUser } from '../../auth/interfaces/auth-user.interface';

// M2's JwtStrategy attaches an AuthUser to req.user. Its `id` is the user id as a string.
export function getUserId(user: AuthUser | undefined): string {
  if (!user?.id) {
    throw new UnauthorizedException('Authentication required');
  }
  return user.id;
}
