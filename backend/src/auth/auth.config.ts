import { ConfigService } from '@nestjs/config';
import { parseDurationToSeconds } from './utils/duration.util';

// Read at runtime through ConfigService so values from .env are always loaded.
export function getAuthConfig(config: ConfigService) {
  return {
    accessSecret:
      config.get<string>('JWT_ACCESS_SECRET') ||
      config.get<string>('JWT_SECRET') ||
      'dev-access-secret-change-me',
    refreshSecret:
      config.get<string>('JWT_REFRESH_SECRET') ||
      'dev-refresh-secret-change-me',
    accessTtlSeconds: parseDurationToSeconds(
      config.get<string>('JWT_ACCESS_TTL'),
      15 * 60,
    ),
    refreshTtlSeconds: parseDurationToSeconds(
      config.get<string>('JWT_REFRESH_TTL'),
      7 * 24 * 3600,
    ),
    // ACC-19: Secure cookies by default (browsers accept them on http://localhost).
    // Set COOKIE_SECURE=false only for tools that refuse Secure cookies over http.
    cookieSecure: config.get<string>('COOKIE_SECURE') !== 'false',
  };
}