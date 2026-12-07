import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import {
  SpaceInviteStatus,
  SpaceRole,
  SpaceType,
} from '../generated/prisma/enums';
import type { SpaceModel } from '../generated/prisma/models/Space';
import { PrismaService } from '../prisma/prisma.service';
import { SpacesService } from './spaces.service';

describe('SpacesService', () => {
  let service: SpacesService;
  let txMock: {
    space: { create: jest.Mock };
    spaceMember: { create: jest.Mock };
    spaceInvite: { update: jest.Mock };
  };
  let prismaMock: {
    space: {
      findMany: jest.Mock;
      update: jest.Mock;
    };
    spaceMember: {
      count: jest.Mock;
      findUnique: jest.Mock;
      delete: jest.Mock;
    };
    spaceInvite: {
      findUnique: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertOwner: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const otherUserId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const inviteId = '22222222-2222-4222-8222-222222222222';

  beforeEach(async () => {
    txMock = {
      space: { create: jest.fn() },
      spaceMember: { create: jest.fn() },
      spaceInvite: { update: jest.fn() },
    };

    prismaMock = {
      space: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
      spaceMember: {
        count: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
      spaceInvite: {
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) =>
        cb(txMock),
      ),
    };

    spaceAccessMock = {
      assertViewer: jest.fn(),
      assertOwner: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SpacesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<SpacesService>(SpacesService);
  });

  it('should create a space and register the creator as OWNER in a transaction', async () => {
    const now = new Date('2026-12-06T22:00:00.000Z');
    const created: SpaceModel = {
      id: spaceId,
      name: 'Eduardo',
      type: SpaceType.PERSONAL,
      createdAt: now,
      updatedAt: now,
    };
    txMock.space.create.mockResolvedValue(created);
    txMock.spaceMember.create.mockResolvedValue({
      id: 'm-1',
      spaceId,
      userId,
      role: SpaceRole.OWNER,
    });

    const result = await service.create(userId, {
      name: 'Eduardo',
      type: SpaceType.PERSONAL,
    });

    expect(txMock.spaceMember.create).toHaveBeenCalledWith({
      data: {
        spaceId,
        userId,
        role: SpaceRole.OWNER,
      },
    });
    expect(result).toEqual({
      ...created,
      myRole: SpaceRole.OWNER,
      memberCount: 1,
    });
  });

  it('should list only spaces where the user is a member with myRole and memberCount', async () => {
    const now = new Date('2026-12-06T22:00:00.000Z');
    prismaMock.space.findMany.mockResolvedValue([
      {
        id: spaceId,
        name: 'Casa',
        type: SpaceType.SHARED,
        createdAt: now,
        updatedAt: now,
        members: [{ role: SpaceRole.VIEWER }],
        _count: { members: 2 },
      },
    ]);

    const result = await service.findAllForUser(userId);

    expect(prismaMock.space.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { members: { some: { userId } } },
      }),
    );
    expect(result).toEqual([
      {
        id: spaceId,
        name: 'Casa',
        type: SpaceType.SHARED,
        createdAt: now,
        updatedAt: now,
        myRole: SpaceRole.VIEWER,
        memberCount: 2,
      },
    ]);
  });

  it('should update a space when caller is OWNER', async () => {
    const now = new Date('2026-12-06T22:00:00.000Z');
    spaceAccessMock.assertOwner.mockResolvedValue({
      space: { id: spaceId, type: SpaceType.SHARED },
    });
    prismaMock.space.update.mockResolvedValue({
      id: spaceId,
      name: 'Casa Renovada',
      type: SpaceType.SHARED,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.update(userId, spaceId, {
      name: 'Casa Renovada',
    });

    expect(spaceAccessMock.assertOwner).toHaveBeenCalledWith(spaceId, userId);
    expect(result.name).toBe('Casa Renovada');
  });

  it('should create a VIEWER invite for a SHARED space', async () => {
    spaceAccessMock.assertOwner.mockResolvedValue({
      space: { id: spaceId, type: SpaceType.SHARED },
    });
    prismaMock.spaceInvite.findUnique.mockResolvedValue(null);
    prismaMock.spaceInvite.create.mockImplementation(
      async (args: { data: object }) => ({ id: inviteId, ...args.data }),
    );

    const invite = await service.createInvite(userId, spaceId, {
      role: SpaceRole.VIEWER,
      expiresInDays: 5,
    });

    expect(invite.role).toBe(SpaceRole.VIEWER);
    expect(invite.status).toBe(SpaceInviteStatus.PENDING);
    expect(invite.code).toHaveLength(8);
  });

  it('should reject creating an invite for a PERSONAL space', async () => {
    spaceAccessMock.assertOwner.mockResolvedValue({
      space: { id: spaceId, type: SpaceType.PERSONAL },
    });

    await expect(
      service.createInvite(userId, spaceId, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('should accept a valid invite applying its configured role (VIEWER/MEMBER)', async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000);
    prismaMock.spaceInvite.findUnique.mockResolvedValue({
      id: inviteId,
      spaceId,
      code: 'ABCD1234',
      role: SpaceRole.VIEWER,
      status: SpaceInviteStatus.PENDING,
      expiresAt: future,
      space: { id: spaceId, name: 'Casa', type: SpaceType.SHARED },
    });
    prismaMock.spaceMember.findUnique.mockResolvedValue(null);
    txMock.spaceMember.create.mockResolvedValue({
      id: 'm-2',
      spaceId,
      userId: otherUserId,
      role: SpaceRole.VIEWER,
    });
    txMock.spaceInvite.update.mockResolvedValue({
      id: inviteId,
      status: SpaceInviteStatus.ACCEPTED,
    });

    const result = await service.acceptInvite(otherUserId, 'abcd1234');

    expect(txMock.spaceMember.create).toHaveBeenCalledWith({
      data: {
        spaceId,
        userId: otherUserId,
        role: SpaceRole.VIEWER,
      },
    });
    expect(result.invite.status).toBe(SpaceInviteStatus.ACCEPTED);
  });

  it('should throw ConflictException when accepting an invite if already a member', async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000);
    prismaMock.spaceInvite.findUnique.mockResolvedValue({
      id: inviteId,
      spaceId,
      code: 'ABCD1234',
      role: SpaceRole.MEMBER,
      status: SpaceInviteStatus.PENDING,
      expiresAt: future,
      space: { id: spaceId },
    });
    prismaMock.spaceMember.findUnique.mockResolvedValue({ id: 'm-1' });

    await expect(
      service.acceptInvite(otherUserId, 'ABCD1234'),
    ).rejects.toThrow(ConflictException);
  });

  it('should revoke a PENDING invite', async () => {
    spaceAccessMock.assertOwner.mockResolvedValue({ space: { id: spaceId } });
    prismaMock.spaceInvite.findUnique.mockResolvedValue({
      id: inviteId,
      spaceId,
      status: SpaceInviteStatus.PENDING,
    });
    prismaMock.spaceInvite.update.mockResolvedValue({
      id: inviteId,
      status: SpaceInviteStatus.REVOKED,
    });

    const result = await service.revokeInvite(userId, spaceId, inviteId);

    expect(result.status).toBe(SpaceInviteStatus.REVOKED);
  });

  it('should prevent removing the last OWNER and allow removing a MEMBER', async () => {
    spaceAccessMock.assertViewer.mockResolvedValue({
      membership: { role: SpaceRole.OWNER },
    });
    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      id: 'm-owner',
      role: SpaceRole.OWNER,
    });
    prismaMock.spaceMember.count.mockResolvedValueOnce(1);

    await expect(
      service.removeMember(userId, spaceId, userId),
    ).rejects.toThrow(BadRequestException);

    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      id: 'm-member',
      role: SpaceRole.MEMBER,
    });
    prismaMock.spaceMember.delete.mockResolvedValue({ id: 'm-member' });

    const removed = await service.removeMember(userId, spaceId, otherUserId);
    expect(removed.id).toBe('m-member');
  });

  it('should forbid non-OWNER from removing another member', async () => {
    spaceAccessMock.assertViewer.mockResolvedValue({
      membership: { role: SpaceRole.MEMBER },
    });

    await expect(
      service.removeMember(userId, spaceId, otherUserId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw NotFoundException when revoking an unknown invite', async () => {
    spaceAccessMock.assertOwner.mockResolvedValue({ space: { id: spaceId } });
    prismaMock.spaceInvite.findUnique.mockResolvedValue(null);

    await expect(
      service.revokeInvite(userId, spaceId, inviteId),
    ).rejects.toThrow(NotFoundException);
  });
});
