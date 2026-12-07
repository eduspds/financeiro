import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import {
  SpaceInviteStatus,
  SpaceRole,
  SpaceType,
} from '../generated/prisma/enums';
import type { SpaceModel } from '../generated/prisma/models/Space';
import type { SpaceInviteModel } from '../generated/prisma/models/SpaceInvite';
import type { SpaceMemberModel } from '../generated/prisma/models/SpaceMember';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSpaceInviteDto } from './dto/create-space-invite.dto';
import { CreateSpaceDto } from './dto/create-space.dto';
import { UpdateSpaceDto } from './dto/update-space.dto';

export interface SpaceWithMembershipSummary extends SpaceModel {
  myRole: SpaceRole;
  memberCount: number;
}

export interface AcceptInviteResult {
  space: SpaceModel;
  membership: SpaceMemberModel;
  invite: SpaceInviteModel;
}

const DEFAULT_INVITE_EXPIRES_DAYS = 7;

@Injectable()
export class SpacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createSpaceDto: CreateSpaceDto,
  ): Promise<SpaceWithMembershipSummary> {
    const space = await this.prisma.$transaction(async (tx) => {
      const createdSpace = await tx.space.create({
        data: {
          name: createSpaceDto.name,
          type: createSpaceDto.type,
        },
      });

      await tx.spaceMember.create({
        data: {
          spaceId: createdSpace.id,
          userId,
          role: SpaceRole.OWNER,
        },
      });

      return createdSpace;
    });

    return {
      ...space,
      myRole: SpaceRole.OWNER,
      memberCount: 1,
    };
  }

  async findAllForUser(userId: string): Promise<SpaceWithMembershipSummary[]> {
    const spaces = await this.prisma.space.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        members: {
          where: { userId },
          select: { role: true },
        },
        _count: {
          select: { members: true },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return spaces.map((space) => ({
      id: space.id,
      name: space.name,
      type: space.type,
      createdAt: space.createdAt,
      updatedAt: space.updatedAt,
      myRole: space.members[0]?.role ?? SpaceRole.VIEWER,
      memberCount: space._count.members,
    }));
  }

  async update(
    userId: string,
    id: string,
    updateSpaceDto: UpdateSpaceDto,
  ): Promise<SpaceModel> {
    const { space: existing } = await this.spaceAccess.assertOwner(id, userId);

    if (
      updateSpaceDto.type === SpaceType.PERSONAL &&
      existing.type === SpaceType.SHARED
    ) {
      const memberCount = await this.prisma.spaceMember.count({
        where: { spaceId: id },
      });

      if (memberCount > 1) {
        throw new BadRequestException(
          'Cannot convert a SHARED space with multiple members to PERSONAL',
        );
      }
    }

    return this.prisma.space.update({
      where: { id },
      data: {
        ...(updateSpaceDto.name !== undefined
          ? { name: updateSpaceDto.name }
          : {}),
        ...(updateSpaceDto.type !== undefined
          ? { type: updateSpaceDto.type }
          : {}),
      },
    });
  }

  async createInvite(
    userId: string,
    spaceId: string,
    dto: CreateSpaceInviteDto,
  ): Promise<SpaceInviteModel> {
    const { space } = await this.spaceAccess.assertOwner(spaceId, userId);

    if (space.type !== SpaceType.SHARED) {
      throw new BadRequestException(
        'Invites can only be created for SHARED spaces',
      );
    }

    const expiresInDays = dto.expiresInDays ?? DEFAULT_INVITE_EXPIRES_DAYS;
    const expiresAt = new Date(
      Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
    );
    const code = await this.generateUniqueInviteCode();

    return this.prisma.spaceInvite.create({
      data: {
        spaceId,
        code,
        role: dto.role ?? SpaceRole.MEMBER,
        status: SpaceInviteStatus.PENDING,
        expiresAt,
        createdByUserId: userId,
      },
    });
  }

  async listInvites(
    userId: string,
    spaceId: string,
  ): Promise<SpaceInviteModel[]> {
    await this.spaceAccess.assertOwner(spaceId, userId);

    return this.prisma.spaceInvite.findMany({
      where: { spaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeInvite(
    userId: string,
    spaceId: string,
    inviteId: string,
  ): Promise<SpaceInviteModel> {
    await this.spaceAccess.assertOwner(spaceId, userId);

    const invite = await this.prisma.spaceInvite.findUnique({
      where: { id: inviteId },
    });

    if (!invite || invite.spaceId !== spaceId) {
      throw new NotFoundException(
        `Invite with id "${inviteId}" not found in this space`,
      );
    }

    if (invite.status !== SpaceInviteStatus.PENDING) {
      throw new BadRequestException('Only PENDING invites can be revoked');
    }

    return this.prisma.spaceInvite.update({
      where: { id: inviteId },
      data: {
        status: SpaceInviteStatus.REVOKED,
      },
    });
  }

  async acceptInvite(
    userId: string,
    rawCode: string,
  ): Promise<AcceptInviteResult> {
    const code = rawCode.trim().toUpperCase();

    const invite = await this.prisma.spaceInvite.findUnique({
      where: { code },
      include: { space: true },
    });

    if (!invite) {
      throw new NotFoundException(`Invite with code "${code}" not found`);
    }

    if (invite.status !== SpaceInviteStatus.PENDING) {
      throw new BadRequestException(
        `Invite is not pending (status: ${invite.status})`,
      );
    }

    const now = new Date();
    if (invite.expiresAt <= now) {
      await this.prisma.spaceInvite.update({
        where: { id: invite.id },
        data: { status: SpaceInviteStatus.EXPIRED },
      });
      throw new BadRequestException('Invite has expired');
    }

    const existingMembership = await this.prisma.spaceMember.findUnique({
      where: {
        spaceId_userId: {
          spaceId: invite.spaceId,
          userId,
        },
      },
    });

    if (existingMembership) {
      throw new ConflictException('User is already a member of this space');
    }

    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.spaceMember.create({
        data: {
          spaceId: invite.spaceId,
          userId,
          role: invite.role,
        },
      });

      const updatedInvite = await tx.spaceInvite.update({
        where: { id: invite.id },
        data: {
          status: SpaceInviteStatus.ACCEPTED,
          acceptedByUserId: userId,
          acceptedAt: now,
        },
      });

      return {
        space: invite.space,
        membership,
        invite: updatedInvite,
      };
    });
  }

  async removeMember(
    userId: string,
    spaceId: string,
    memberUserId: string,
  ): Promise<SpaceMemberModel> {
    const { membership: caller } = await this.spaceAccess.assertViewer(
      spaceId,
      userId,
    );

    if (userId !== memberUserId && caller.role !== SpaceRole.OWNER) {
      throw new ForbiddenException(
        'Only space owners can remove other members',
      );
    }

    const targetMembership = await this.prisma.spaceMember.findUnique({
      where: {
        spaceId_userId: {
          spaceId,
          userId: memberUserId,
        },
      },
    });

    if (!targetMembership) {
      throw new NotFoundException('Member not found in this space');
    }

    if (targetMembership.role === SpaceRole.OWNER) {
      const ownerCount = await this.prisma.spaceMember.count({
        where: {
          spaceId,
          role: SpaceRole.OWNER,
        },
      });

      if (ownerCount <= 1) {
        throw new BadRequestException(
          'Cannot remove the last OWNER of a space',
        );
      }
    }

    return this.prisma.spaceMember.delete({
      where: { id: targetMembership.id },
    });
  }

  private async generateUniqueInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = randomBytes(4).toString('hex').toUpperCase();
      const existing = await this.prisma.spaceInvite.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!existing) {
        return candidate;
      }
    }

    return randomBytes(6).toString('hex').toUpperCase();
  }
}
