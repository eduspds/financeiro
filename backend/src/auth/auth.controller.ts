import { Controller, Get } from '@nestjs/common';
import type { UserModel } from '../generated/prisma/models/User';
import { AuthService } from './auth.service';
import type { AuthMeResponse } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('me')
  async getMe(@CurrentUser() user: UserModel): Promise<AuthMeResponse> {
    return this.authService.getMe(user.id);
  }
}
