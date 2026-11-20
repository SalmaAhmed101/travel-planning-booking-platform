import { SetMetadata } from '@nestjs/common';

export const ALLOW_PENDING_PASSWORD_CHANGE_KEY = 'allowPendingPasswordChange';

// Routes a user may call while they still have to replace a temporary password
// (ACC-07a, ACC-13). Every other protected route answers 403 PASSWORD_CHANGE_REQUIRED.
export const AllowPendingPasswordChange = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);