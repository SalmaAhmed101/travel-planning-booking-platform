// src/auth/strategies/jwt.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, ExtractJwt } from 'passport-jwt';
import { Request } from 'express';
import { UsersService } from '../../users/users.service';
import { AccountStatus } from '../../common/enums';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly usersService: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // 1. Check HttpOnly cookies (ACC-19)
        (req: Request) => req?.cookies?.access_token || req?.cookies?.jwt || null,
        // 2. Fallback to Bearer Token in Authorization header (Swagger UI support)
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'supersecretkey',
    });
  }

  async validate(payload: { sub: string; email: string; role: string }) {
    const user = await this.usersService.findById(payload.sub);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Account disabled or session expired');
    }
    // Object returned here is attached to req.user and feeds @CurrentUser()
    return user;
  }
}