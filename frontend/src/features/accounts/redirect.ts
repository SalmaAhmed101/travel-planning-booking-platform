// Owner: M2 (Req: ACC-04, ACC-10)
// Where to send the user after login / registration.

// Only same-site paths are allowed as ?next= (no "//evil.com", no full URLs),
// and never back to the auth pages themselves.
export function safeNext(next: string | null | undefined): string | null {
  if (!next) return null;
  let value: string;
  try {
    value = decodeURIComponent(next);
  } catch {
    return null;
  }
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return null;
  }
  const path = value.split(/[?#]/)[0];
  if (path === '/login' || path === '/register') return null;
  return value;
}

// ACC-07a / ACC-13: an account with a temporary password must change it first.
// ACC-10: otherwise return to the restricted action, else the role's home (ACC-04).
export function postLoginDestination(opts: {
  next: string | null | undefined;
  homePath: string | null | undefined;
  mustChangePassword?: boolean;
}): string {
  const next = safeNext(opts.next);
  if (opts.mustChangePassword) {
    return next
      ? `/change-password?forced=1&next=${encodeURIComponent(next)}`
      : '/change-password?forced=1';
  }
  return next ?? opts.homePath ?? '/';
}

// Keeps ?next= when moving between the login and register pages.
export function withNext(path: string, next: string | null | undefined): string {
  const safe = safeNext(next);
  return safe ? `${path}?next=${encodeURIComponent(safe)}` : path;
}
