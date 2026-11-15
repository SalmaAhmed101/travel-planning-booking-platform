import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ProviderType, Role } from '../../common/enums';
import { AuthUser } from '../interfaces/auth-user.interface';
import { AUTH_ERRORS } from '../auth.constants';

/**
 * ACC-11 / ACC-13: a moderator may manage only the airline or hotel they are linked to.
 * Admins always pass. Use it in services when the provider id is not the route's :id
 * (for example, load a flight, then call assertModeratorOf(user, 'airline', flight.airlineId)).
 */
export function assertModeratorOf(
  user: AuthUser,
  providerType: ProviderType | 'airline' | 'hotel',
  providerId: string | Types.ObjectId | null | undefined,
): void {
  if (user.role === Role.ADMIN) return;

  const expectedRole =
    providerType === ProviderType.HOTEL
      ? Role.HOTEL_MODERATOR
      : Role.AIRLINE_MODERATOR;
  if (user.role !== expectedRole) {
    throw new ForbiddenException({
      statusCode: 403,
      error: 'Forbidden',
      code: AUTH_ERRORS.FORBIDDEN,
      message: 'You do not have permission to perform this action',
    });
  }

  if (
    !providerId ||
    user.providerType !== providerType ||
    !user.providerId ||
    user.providerId !== String(providerId)
  ) {
    // 404 so a moderator cannot discover other providers' resources
    const label = providerType === ProviderType.HOTEL ? 'Hotel' : 'Airline';
    throw new NotFoundException(`${label} not found`);
  }
}