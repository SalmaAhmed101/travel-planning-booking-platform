// Owner: M2 (Req: ACC-09)
// GET/PATCH /api/users/me (toPublicUser in the backend)
export interface AccountProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredCurrency: string;
  role: string;
  accountStatus: string;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}
