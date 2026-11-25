export function loginHref(next?: string): string {
  if (typeof window !== 'undefined' && window.location.pathname === '/login') {
    return '/login';
  }
  const target =
    next ??
    (typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/');
  if (!target || target === '/' || target.startsWith('/login')) {
    return '/login';
  }
  return `/login?next=${encodeURIComponent(target)}`;
}

export function homePathForRole(role?: string | null): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'AIRLINE_MODERATOR':
      return '/moderator/airline';
    case 'HOTEL_MODERATOR':
      return '/moderator/hotel';
    default:
      return '/';
  }
}
