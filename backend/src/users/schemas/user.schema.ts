import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { Role, AccountStatus, ProviderType } from '../../common/enums';

export type UserDocument = User & Document;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  // bcrypt hash, never returned unless selected with '+password' (GEN-13)
  @Prop({ required: true, select: false })
  password: string;

  @Prop({ required: true, trim: true })
  fullName: string;

  // ACC-09
  @Prop({ type: String, trim: true, default: null })
  phone: string | null;

  // ACC-09 / ITN-18: display currency for itinerary budgets
  @Prop({
    type: String,
    uppercase: true,
    trim: true,
    default: () => process.env.PLATFORM_CURRENCY || 'USD',
  })
  preferredCurrency: string;

  @Prop({ required: true, enum: Role, default: Role.USER })
  role: Role;

  // ACTIVE | SUSPENDED (by admin, ACC-15/16) | DEACTIVATED (by the user, ACC-12)
  @Prop({ required: true, enum: AccountStatus, default: AccountStatus.ACTIVE })
  accountStatus: AccountStatus;

  // ACC-01: when the terms-and-privacy consent was given
  @Prop({ type: Date, default: null })
  termsAcceptedAt: Date | null;

  // ACC-05
  @Prop({ default: 0 })
  failedLoginAttempts: number;

  @Prop({ type: Date, default: null })
  lockoutUntil: Date | null;

  // ACC-07a / ACC-13: set when an admin gives the account a temporary password
  @Prop({ default: false })
  mustChangePassword: boolean;

  // ACC-06: SHA-256 hash of the current refresh token (null = logged out / revoked)
  @Prop({ type: String, default: null, select: false })
  refreshTokenHash: string | null;

  // ACC-06: last authenticated request, used for the 30-minute inactivity expiry
  @Prop({ type: Date, default: null })
  lastActivityAt: Date | null;

  @Prop({ type: Date, default: null })
  lastLoginAt: Date | null;

  // ACC-13: moderators are linked to exactly one airline or hotel
  @Prop({
    type: String,
    enum: [ProviderType.AIRLINE, ProviderType.HOTEL, null],
    default: null,
  })
  providerType: ProviderType | null;

  @Prop({ type: Types.ObjectId, default: null })
  providerId: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  suspendedAt: Date | null;

  @Prop({ type: Date, default: null })
  deactivatedAt: Date | null;

  // set by { timestamps: true }
  createdAt?: Date;
  updatedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ role: 1, accountStatus: 1 });
UserSchema.index({ providerType: 1, providerId: 1 });