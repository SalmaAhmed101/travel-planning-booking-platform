import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/get-user.decorator';

@Controller('auth')
export class AuthController {
  // ACC-19: Get profile of authenticated user via httpOnly cookie JWT
  @Get('me')
  getProfile(@CurrentUser() user: any) {
    return user;
  }
}

