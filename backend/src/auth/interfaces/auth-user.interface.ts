import { Types } from 'mongoose';
import { AccountStatus, ProviderType, Role } from '../../common/enums';

// The object attached to req.user by JwtStrategy; read it with @CurrentUser().
export interface AuthUser {
  _id: Types.ObjectId;
  id: string;
  email: string;
  fullName: string;
  role: Role;
  accountStatus: AccountStatus;
  providerType: ProviderType | null; // moderators only
  providerId: string | null; // moderators only: the airline/hotel they manage
  mustChangePassword: boolean;
  preferredCurrency: string;
}