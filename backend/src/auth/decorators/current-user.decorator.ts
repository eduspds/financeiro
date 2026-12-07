import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserModel } from '../../generated/prisma/models/User';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UserModel => {
    const request = ctx.switchToHttp().getRequest<{ user: UserModel }>();
    return request.user;
  },
);
