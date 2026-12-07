import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import type { PaymentManualModel } from '../generated/prisma/models/PaymentManual';
import { PrismaService } from '../prisma/prisma.service';
import { ManualsService } from './manuals.service';

describe('ManualsService', () => {
  let service: ManualsService;
  let prismaMock: {
    account: { findUnique: jest.Mock };
    paymentManual: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertEditor: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const otherSpaceId = '22222222-2222-4222-8222-222222222222';
  const accountId = '33333333-3333-4333-8333-333333333333';
  const manualId = '44444444-4444-4444-8444-444444444444';

  beforeEach(async () => {
    prismaMock = {
      account: { findUnique: jest.fn() },
      paymentManual: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertEditor: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ManualsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<ManualsService>(ManualsService);
  });

  it('should create a manual when editor has access and optional account belongs to same space', async () => {
    const now = new Date('2026-12-07T18:35:00.000Z');
    const expected: PaymentManualModel = {
      id: manualId,
      spaceId,
      accountId,
      title: 'Energia Cemig',
      accessUrl: 'https://atendimento.cemig.com.br',
      instructions: '1. Acessar site\n2. Baixar segunda via',
      createdAt: now,
      updatedAt: now,
    };
    prismaMock.account.findUnique.mockResolvedValue({ id: accountId, spaceId });
    prismaMock.paymentManual.create.mockResolvedValue(expected);

    const result = await service.create(userId, {
      spaceId,
      accountId,
      title: 'Energia Cemig',
      accessUrl: 'https://atendimento.cemig.com.br',
      instructions: '1. Acessar site\n2. Baixar segunda via',
    });

    expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(spaceId, userId);
    expect(result).toEqual(expected);
  });

  it('should reject creating manual when account belongs to a different space', async () => {
    prismaMock.account.findUnique.mockResolvedValue({
      id: accountId,
      spaceId: otherSpaceId,
    });

    await expect(
      service.create(userId, {
        spaceId,
        accountId,
        title: 'Energia Cemig',
        instructions: 'Passo 1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should allow VIEWER to list and read manual by id', async () => {
    prismaMock.paymentManual.findMany.mockResolvedValue([]);
    prismaMock.paymentManual.findUnique.mockResolvedValue({
      id: manualId,
      spaceId,
      title: 'Internet',
    });

    await service.findAllBySpace(userId, spaceId);
    const manual = await service.findOne(userId, manualId);

    expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(spaceId, userId);
    expect(manual.id).toBe(manualId);
  });

  it('should forbid VIEWER from updating or deleting a manual', async () => {
    prismaMock.paymentManual.findUnique.mockResolvedValue({
      id: manualId,
      spaceId,
    });
    spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

    await expect(
      service.update(userId, manualId, { title: 'Novo Título' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.remove(userId, manualId)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should throw NotFoundException when manual does not exist', async () => {
    prismaMock.paymentManual.findUnique.mockResolvedValue(null);

    await expect(service.findOne(userId, manualId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
