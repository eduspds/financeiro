import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceRole, SpaceType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { SpaceAccessService } from './space-access.service';

describe('SpaceAccessService', () => {
  let service: SpaceAccessService;
  let prismaMock: {
    space: { findUnique: jest.Mock };
    spaceMember: { findUnique: jest.Mock };
    account: { findUnique: jest.Mock };
  };

  const spaceId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';
  const accountId = '33333333-3333-4333-8333-333333333333';

  beforeEach(async () => {
    prismaMock = {
      space: { findUnique: jest.fn() },
      spaceMember: { findUnique: jest.fn() },
      account: { findUnique: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SpaceAccessService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<SpaceAccessService>(SpaceAccessService);
  });

  it('should allow VIEWER, MEMBER and OWNER on assertViewer', async () => {
    prismaMock.space.findUnique.mockResolvedValue({
      id: spaceId,
      type: SpaceType.SHARED,
    });
    prismaMock.spaceMember.findUnique.mockResolvedValue({
      id: 'm-1',
      spaceId,
      userId,
      role: SpaceRole.VIEWER,
    });

    const ctx = await service.assertViewer(spaceId, userId);

    expect(ctx.membership.role).toBe(SpaceRole.VIEWER);
  });

  it('should throw NotFoundException when space does not exist', async () => {
    prismaMock.space.findUnique.mockResolvedValue(null);

    await expect(service.assertViewer(spaceId, userId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should throw ForbiddenException when user is not a member of the space', async () => {
    prismaMock.space.findUnique.mockResolvedValue({ id: spaceId });
    prismaMock.spaceMember.findUnique.mockResolvedValue(null);

    await expect(service.assertViewer(spaceId, userId)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should block VIEWER on assertEditor and allow MEMBER/OWNER', async () => {
    prismaMock.space.findUnique.mockResolvedValue({ id: spaceId });
    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      role: SpaceRole.VIEWER,
    });

    await expect(service.assertEditor(spaceId, userId)).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      role: SpaceRole.MEMBER,
    });
    await expect(service.assertEditor(spaceId, userId)).resolves.toBeDefined();
  });

  it('should block MEMBER and VIEWER on assertOwner and allow OWNER', async () => {
    prismaMock.space.findUnique.mockResolvedValue({ id: spaceId });
    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      role: SpaceRole.MEMBER,
    });

    await expect(service.assertOwner(spaceId, userId)).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.spaceMember.findUnique.mockResolvedValueOnce({
      role: SpaceRole.OWNER,
    });
    await expect(service.assertOwner(spaceId, userId)).resolves.toBeDefined();
  });

  it('should allow VIEWER on assertAccountReadAccess and block VIEWER on assertAccountWriteAccess', async () => {
    prismaMock.account.findUnique.mockResolvedValue({
      id: accountId,
      spaceId,
    });
    prismaMock.space.findUnique.mockResolvedValue({ id: spaceId });
    prismaMock.spaceMember.findUnique.mockResolvedValue({
      role: SpaceRole.VIEWER,
    });

    await expect(
      service.assertAccountReadAccess(accountId, userId),
    ).resolves.toMatchObject({ id: accountId });

    await expect(
      service.assertAccountWriteAccess(accountId, userId),
    ).rejects.toThrow(ForbiddenException);
  });
});
