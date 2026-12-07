import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { UserModel } from '../../generated/prisma/models/User';
import { AuthService } from '../auth.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

interface RequestWithHeaders {
  headers: Record<string, string | string[] | undefined>;
  user?: UserModel;
}

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const authorization = this.getHeaderValue(request.headers.authorization);

    if (authorization) {
      const match = authorization.match(/^Bearer\s+(.+)$/i);
      if (!match) {
        throw new UnauthorizedException('Invalid Authorization header format');
      }

      request.user = await this.authService.authenticateFromBearer(
        match[1].trim(),
      );
      return true;
    }

    const nodeEnv = this.configService.get<string>('NODE_ENV');
    const allowDevBypass =
      nodeEnv !== 'production' &&
      this.configService.get<string>('ALLOW_DEV_AUTH_BYPASS') === 'true';

    if (allowDevBypass) {
      const devEmail = this.getHeaderValue(request.headers['x-dev-user-email']);
      if (devEmail) {
        const devName = this.getHeaderValue(request.headers['x-dev-user-name']);
        request.user = await this.authService.authenticateDevBypass(
          devEmail,
          devName,
        );
        return true;
      }
    }

    throw new UnauthorizedException('Authentication required');
  }

  private getHeaderValue(
    value: string | string[] | undefined,
  ): string | undefined {
    if (typeof value === 'string') {
      return value;
    }
    if (Array.isArray(value) && value.length > 0) {
      return value[0];
    }
    return undefined;
  }
}
