import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
} from '../auth.constants';

// One place for cookie options, so setting and clearing always match (ACC-19)
export function baseAuthCookie(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'lax' };
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_COOKIE, { ...baseAuthCookie(secure), path: '/' });
  res.clearCookie(REFRESH_COOKIE, {
    ...baseAuthCookie(secure),
    path: REFRESH_COOKIE_PATH,
  });
}