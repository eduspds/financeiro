import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  AccountType,
  InvoiceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import type { TransactionModel } from '../generated/prisma/models/Transaction';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  let service: TransactionsService;
  let prismaMock: {
    category: { findUnique: jest.Mock };
    transaction: {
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
    assertAccountWriteAccess: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const sharedSpaceId = '22222222-2222-4222-8222-222222222222';
  const accountId = '33333333-3333-4333-8333-333333333333';
  const categoryId = 'aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb';

  beforeEach(async () => {
    prismaMock = {
      category: { findUnique: jest.fn() },
      transaction: {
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
      assertAccountWriteAccess: jest
        .fn()
        .mockResolvedValue({ id: accountId, type: AccountType.CHECKING }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<TransactionsService>(TransactionsService);
  });

  describe('create', () => {
    it('should create an INCOME transaction checking editor and account write access', async () => {
      const now = new Date('2026-12-06T23:45:00.000Z');
      const txDate = '2026-12-05T12:00:00.000Z';
      const expected: TransactionModel = {
        id: '44444444-4444-4444-8444-444444444444',
        spaceId,
        accountId,
        categoryId: null,
        invoiceId: null,
        installmentGroupId: null,
        installmentNumber: null,
        totalInstallments: null,
        importedFingerprint: null,
        type: TransactionType.INCOME,
        description: 'Salário',
        amount: new Prisma.Decimal('5200.75'),
        date: new Date(txDate),
        createdAt: now,
        updatedAt: now,
      };
      prismaMock.transaction.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        spaceId,
        accountId,
        type: TransactionType.INCOME,
        description: 'Salário',
        amount: '5200.75',
        date: txDate,
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        accountId,
        userId,
      );
      expect(result).toEqual(expected);
    });

    it('should allow creating a cross-space transaction when user has write access to both', async () => {
      prismaMock.transaction.create.mockResolvedValue({ id: 'tx-1' });

      await service.create(userId, {
        spaceId: sharedSpaceId,
        accountId,
        type: TransactionType.EXPENSE,
        description: 'Conta de luz',
        amount: '185.40',
        date: '2026-12-06T18:00:00.000Z',
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        sharedSpaceId,
        userId,
      );
      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        accountId,
        userId,
      );
    });

    it('should propagate ForbiddenException when viewer tries to create transaction', async () => {
      spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

      await expect(
        service.create(userId, {
          spaceId,
          type: TransactionType.EXPENSE,
          description: 'Internet',
          amount: '99.90',
          date: '2026-12-06T10:00:00.000Z',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException when category belongs to a different space', async () => {
      prismaMock.category.findUnique.mockResolvedValue({
        id: categoryId,
        spaceId: sharedSpaceId,
        type: TransactionType.EXPENSE,
      });

      await expect(
        service.create(userId, {
          spaceId,
          categoryId,
          type: TransactionType.EXPENSE,
          description: 'Internet',
          amount: '99.90',
          date: '2026-12-06T10:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAllBySpace', () => {
    it('should list transactions applying filters after asserting viewer access', async () => {
      const startDate = '2026-12-01T00:00:00.000Z';
      const endDate = '2026-12-31T23:59:59.999Z';
      prismaMock.transaction.findMany.mockResolvedValue([]);

      await service.findAllBySpace(userId, {
        spaceId,
        categoryId,
        type: TransactionType.EXPENSE,
        startDate,
        endDate,
      });

      expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(prismaMock.transaction.findMany).toHaveBeenCalledWith({
        where: {
          spaceId,
          categoryId,
          type: TransactionType.EXPENSE,
          date: {
            gte: new Date(startDate),
            lte: new Date(endDate),
          },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      });
    });

    it('should throw BadRequestException when startDate is greater than endDate', async () => {
      await expect(
        service.findAllBySpace(userId, {
          spaceId,
          startDate: '2026-12-10T00:00:00.000Z',
          endDate: '2026-12-01T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update and remove', () => {
    const txId = '44444444-4444-4444-8444-444444444444';
    const newAccountId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    it('should update transaction when editor has access and validations pass', async () => {
      prismaMock.transaction.findUnique.mockResolvedValue({
        id: txId,
        spaceId,
        accountId,
        invoiceId: null,
        type: TransactionType.EXPENSE,
        invoice: null,
      });
      spaceAccessMock.assertAccountWriteAccess.mockResolvedValue({
        id: newAccountId,
        type: AccountType.CHECKING,
      });
      prismaMock.transaction.update.mockResolvedValue({
        id: txId,
        description: 'Atualizado',
      });

      const result = await service.update(userId, txId, {
        accountId: newAccountId,
        description: 'Atualizado',
        amount: '310.25',
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(result.description).toBe('Atualizado');
    });

    it('should throw BadRequestException when editing a transaction on a PAID invoice', async () => {
      prismaMock.transaction.findUnique.mockResolvedValue({
        id: txId,
        spaceId,
        accountId,
        invoiceId: 'inv-1',
        type: TransactionType.EXPENSE,
        invoice: { id: 'inv-1', status: InvoiceStatus.PAID },
      });

      await expect(
        service.update(userId, txId, { description: 'Tentativa' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when deleting an individual installment transaction', async () => {
      prismaMock.transaction.findUnique.mockResolvedValue({
        id: txId,
        spaceId,
        invoiceId: 'inv-1',
        installmentGroupId: 'grp-1',
        invoice: { id: 'inv-1', status: InvoiceStatus.OPEN },
      });

      await expect(service.remove(userId, txId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException when transaction does not exist', async () => {
      prismaMock.transaction.findUnique.mockResolvedValue(null);

      await expect(service.remove(userId, txId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
