import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceRole } from '../generated/prisma/enums';
import type { AccountModel } from '../generated/prisma/models/Account';
import type { SpaceModel } from '../generated/prisma/models/Space';
import type { SpaceMemberModel } from '../generated/prisma/models/SpaceMember';
import { PrismaService } from '../prisma/prisma.service';

export interface SpaceMembershipContext {
  space: SpaceModel;
  membership: SpaceMemberModel;
}

@Injectable()
export class SpaceAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertViewer(
    spaceId: string,
    userId: string,
  ): Promise<SpaceMembershipContext> {
    const space = await this.prisma.space.findUnique({
      where: { id: spaceId },
    });

    if (!space) {
      throw new NotFoundException(`Space with id "${spaceId}" not found`);
    }

    const membership = await this.prisma.spaceMember.findUnique({
      where: {
        spaceId_userId: {
          spaceId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You do not have access to this space');
    }

    return { space, membership };
  }

  async assertEditor(
    spaceId: string,
    userId: string,
  ): Promise<SpaceMembershipContext> {
    const context = await this.assertViewer(spaceId, userId);

    if (context.membership.role === SpaceRole.VIEWER) {
      throw new ForbiddenException(
        'Viewers do not have permission to modify data in this space',
      );
    }

    return context;
  }

  async assertOwner(
    spaceId: string,
    userId: string,
  ): Promise<SpaceMembershipContext> {
    const context = await this.assertViewer(spaceId, userId);

    if (context.membership.role !== SpaceRole.OWNER) {
      throw new ForbiddenException(
        'Only space owners can perform this operation',
      );
    }

    return context;
  }

  async assertAccountReadAccess(
    accountId: string,
    userId: string,
  ): Promise<AccountModel> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      throw new NotFoundException(`Account with id "${accountId}" not found`);
    }

    await this.assertViewer(account.spaceId, userId);
    return account;
  }

  async assertAccountWriteAccess(
    accountId: string,
    userId: string,
  ): Promise<AccountModel> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      throw new NotFoundException(`Account with id "${accountId}" not found`);
    }

    await this.assertEditor(account.spaceId, userId);
    return account;
  }
}
