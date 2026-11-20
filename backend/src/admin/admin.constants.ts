// Audit actions written by the admin module (GEN-07)
export const ADMIN_AUDIT = {
  PASSWORD_RESET: 'PASSWORD_RESET',
  MODERATOR_CREATED: 'MODERATOR_CREATED',
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  ACCOUNT_REACTIVATED: 'ACCOUNT_REACTIVATED',
  PROVIDER_DEACTIVATED: 'PROVIDER_DEACTIVATED',
  PROVIDER_REACTIVATED: 'PROVIDER_REACTIVATED',
} as const;

// Notification types sent by the admin module (GEN-01)
export const ADMIN_NOTIFICATIONS = {
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  ACCOUNT_REACTIVATED: 'ACCOUNT_REACTIVATED',
  PROVIDER_DEACTIVATED: 'PROVIDER_DEACTIVATED',
  PROVIDER_REACTIVATED: 'PROVIDER_REACTIVATED',
} as const;

// Makes user input safe to use inside a regular expression (search)
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
