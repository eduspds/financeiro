import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import type { TransferModel } from '../generated/prisma/models/Transfer';
import { PrismaService } from '../prisma/prisma.service';
import { TransfersService } from './transfers.service';

describe('TransfersService', () => {
  let service: TransfersService;
  let prismaMock: {
    transfer: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertAccountReadAccess: jest.Mock;
    assertAccountWriteAccess: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const fromAccountId = '22222222-2222-4222-8222-222222222222';
  const toAccountId = '33333333-3333-4333-8333-333333333333';
  const transferId = '55555555-5555-4555-8555-555555555555';

  beforeEach(async () => {
    prismaMock = {
      transfer: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertAccountReadAccess: jest.fn().mockResolvedValue({}),
      assertAccountWriteAccess: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransfersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<TransfersService>(TransfersService);
  });

  describe('create', () => {
    it('should require write access on source account and read access on destination account', async () => {
      const now = new Date('2026-12-07T00:05:00.000Z');
      const expected: TransferModel = {
        id: transferId,
        fromAccountId,
        toAccountId,
        amount: new Prisma.Decimal('200.50'),
        description: 'Repasse casa',
        date: now,
        createdAt: now,
        updatedAt: now,
      };
      prismaMock.transfer.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        fromAccountId,
        toAccountId,
        amount: '200.50',
        description: 'Repasse casa',
        date: '2026-12-07T00:05:00.000Z',
      });

      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        fromAccountId,
        userId,
      );
      expect(spaceAccessMock.assertAccountReadAccess).toHaveBeenCalledWith(
        toAccountId,
        userId,
      );
      expect(result).toEqual(expected);
    });

    it('should forbid transfer when user is only VIEWER on source account', async () => {
      spaceAccessMock.assertAccountWriteAccess.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.create(userId, {
          fromAccountId,
          toAccountId,
          amount: '100.00',
          date: '2026-12-06T10:00:00.000Z',
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(prismaMock.transfer.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when fromAccountId equals toAccountId', async () => {
      await expect(
        service.create(userId, {
          fromAccountId,
          toAccountId: fromAccountId,
          amount: '100.00',
          date: '2026-12-06T10:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAllBySpace', () => {
    it('should list transfers after asserting viewer access', async () => {
      prismaMock.transfer.findMany.mockResolvedValue([]);

      await service.findAllBySpace(userId, spaceId);

      expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
    });
  });

  describe('update and remove', () => {
    it('should update transfer when not linked to an invoice', async () => {
      prismaMock.transfer.findUnique.mockResolvedValue({
        id: transferId,
        fromAccountId,
        toAccountId,
        creditCardInvoice: null,
      });
      prismaMock.transfer.update.mockResolvedValue({ id: transferId });

      await service.update(userId, transferId, { amount: '400.00' });

      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        fromAccountId,
        userId,
      );
      expect(spaceAccessMock.assertAccountReadAccess).toHaveBeenCalledWith(
        toAccountId,
        userId,
      );
      expect(prismaMock.transfer.update).toHaveBeenCalledTimes(1);
    });

    it('should block deleting a transfer linked to a credit card invoice', async () => {
      prismaMock.transfer.findUnique.mockResolvedValue({
        id: transferId,
        fromAccountId,
        toAccountId,
        creditCardInvoice: { id: 'inv-1' },
      });

      await expect(service.remove(userId, transferId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException when transfer does not exist', async () => {
      prismaMock.transfer.findUnique.mockResolvedValue(null);

      await expect(service.remove(userId, transferId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
