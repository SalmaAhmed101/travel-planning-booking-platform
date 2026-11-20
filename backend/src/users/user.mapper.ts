import { Types } from 'mongoose';
import { User } from './schemas/user.schema';
import { AuthUser } from '../auth/interfaces/auth-user.interface';

export type UserRecord = User & { _id: Types.ObjectId };

// Safe view of a user returned by the API (no password, tokens or lockout data)
export function toPublicUser(user: UserRecord) {
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    phone: user.phone ?? null,
    preferredCurrency: user.preferredCurrency,
    role: user.role,
    accountStatus: user.accountStatus,
    providerType: user.providerType ?? null,
    providerId: user.providerId ? String(user.providerId) : null,
    mustChangePassword: !!user.mustChangePassword,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;

export function toAuthUser(user: UserRecord): AuthUser {
  return {
    _id: user._id,
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    accountStatus: user.accountStatus,
    providerType: user.providerType ?? null,
    providerId: user.providerId ? String(user.providerId) : null,
    mustChangePassword: !!user.mustChangePassword,
    preferredCurrency: user.preferredCurrency,
  };
}