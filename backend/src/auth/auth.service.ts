import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { SpaceRole, SpaceType } from '../generated/prisma/enums';
import type { UserModel } from '../generated/prisma/models/User';
import { PrismaService } from '../prisma/prisma.service';
import { FirebaseAdminService } from './firebase-admin.service';

export interface AuthMeResponse {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: Date;
  spaces: Array<{
    spaceId: string;
    name: string;
    type: SpaceType;
    role: SpaceRole;
  }>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly firebaseAdminService: FirebaseAdminService,
  ) {}

  async authenticateFromBearer(token: string): Promise<UserModel> {
    const decoded = await this.firebaseAdminService.verifyIdToken(token);

    if (!decoded.email) {
      throw new UnauthorizedException(
        'Firebase token does not contain an email address',
      );
    }

    const email = decoded.email.trim().toLowerCase();
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim().length > 0
        ? decoded.name.trim()
        : (email.split('@')[0] ?? 'User');
    const name = displayName.slice(0, 120);
    const avatarUrl =
      typeof decoded.picture === 'string' && decoded.picture.trim().length > 0
        ? decoded.picture.trim()
        : null;

    try {
      const existingByUid = await this.prisma.user.findUnique({
        where: { firebaseUid: decoded.uid },
      });

      if (existingByUid) {
        return await this.prisma.user.update({
          where: { id: existingByUid.id },
          data: {
            email,
            name,
            avatarUrl,
          },
        });
      }

      const existingByEmail = await this.prisma.user.findUnique({
        where: { email },
      });

      if (existingByEmail) {
        return await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            firebaseUid: decoded.uid,
            name,
            avatarUrl,
          },
        });
      }

      return await this.prisma.user.create({
        data: {
          firebaseUid: decoded.uid,
          email,
          name,
          avatarUrl,
        },
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const existing =
          (await this.prisma.user.findUnique({
            where: { firebaseUid: decoded.uid },
          })) ?? (await this.prisma.user.findUnique({ where: { email } }));
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  async authenticateDevBypass(
    rawEmail: string,
    rawName?: string,
  ): Promise<UserModel> {
    const email = rawEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
      throw new UnauthorizedException('Invalid x-dev-user-email header');
    }

    const fallbackName = email.split('@')[0] ?? 'Dev User';
    const name = (rawName?.trim() || fallbackName).slice(0, 120);
    const firebaseUid = `dev:${email}`.slice(0, 128);

    try {
      return await this.prisma.user.upsert({
        where: { email },
        update: rawName?.trim() ? { name } : {},
        create: {
          firebaseUid,
          email,
          name,
          avatarUrl: null,
        },
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const existing =
          (await this.prisma.user.findUnique({ where: { email } })) ??
          (await this.prisma.user.findUnique({ where: { firebaseUid } }));
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }

  async getMe(userId: string): Promise<AuthMeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          include: {
            space: true,
          },
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`User with id "${userId}" not found`);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      spaces: user.memberships.map((membership) => ({
        spaceId: membership.space.id,
        name: membership.space.name,
        type: membership.space.type,
        role: membership.role,
      })),
    };
  }
}
