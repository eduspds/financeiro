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
  SpaceType,
  TransactionType,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { BalancesService } from './balances.service';

describe('BalancesService', () => {
  let service: BalancesService;
  let prismaMock: {
    account: { findMany: jest.Mock };
    category: { findMany: jest.Mock };
    transaction: { groupBy: jest.Mock };
    transfer: { groupBy: jest.Mock };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const accountId1 = '22222222-2222-4222-8222-222222222222';
  const accountId2 = '33333333-3333-4333-8333-333333333333';
  const otherSpaceAccountId = '44444444-4444-4444-8444-444444444444';
  const categoryId1 = '55555555-5555-4555-8555-555555555555';
  const categoryId2 = '66666666-6666-4666-8666-666666666666';

  beforeEach(async () => {
    prismaMock = {
      account: { findMany: jest.fn() },
      category: { findMany: jest.fn() },
      transaction: { groupBy: jest.fn() },
      transfer: { groupBy: jest.fn().mockResolvedValue([]) },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({
        space: { id: spaceId, name: 'Eduardo', type: SpaceType.PERSONAL },
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BalancesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<BalancesService>(BalancesService);
  });

  describe('getAccountBalancesBySpace', () => {
    it('should calculate account balances including transfers and cross-space transactions', async () => {
      prismaMock.account.findMany.mockResolvedValue([
        {
          id: accountId1,
          spaceId,
          name: 'Nubank',
          type: AccountType.CHECKING,
          initialBalance: new Prisma.Decimal('1500.00'),
          isActive: true,
        },
        {
          id: accountId2,
          spaceId,
          name: 'Caixinha',
          type: AccountType.VAULT,
          initialBalance: new Prisma.Decimal('300.25'),
          isActive: false,
        },
      ]);
      prismaMock.transaction.groupBy.mockResolvedValue([
        {
          accountId: accountId1,
          type: TransactionType.INCOME,
          _sum: { amount: new Prisma.Decimal('500.00') },
        },
        {
          accountId: accountId1,
          type: TransactionType.EXPENSE,
          _sum: { amount: new Prisma.Decimal('325.50') },
        },
      ]);
      prismaMock.transfer.groupBy
        .mockResolvedValueOnce([
          {
            toAccountId: accountId2,
            _sum: { amount: new Prisma.Decimal('100.00') },
          },
        ])
        .mockResolvedValueOnce([
          {
            fromAccountId: accountId1,
            _sum: { amount: new Prisma.Decimal('100.00') },
          },
        ]);

      const result = await service.getAccountBalancesBySpace(userId, spaceId);

      expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(result[0].currentBalance).toBe('1574.50');
      expect(result[1].currentBalance).toBe('400.25');
    });

    it('should propagate ForbiddenException when user does not have access to space', async () => {
      spaceAccessMock.assertViewer.mockRejectedValue(new ForbiddenException());

      await expect(
        service.getAccountBalancesBySpace(userId, spaceId),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getSpaceSummary', () => {
    it('should compute space totals, withoutAccount, crossSpaceMovements and accumulated accountsTotalBalance', async () => {
      prismaMock.account.findMany.mockResolvedValue([
        { id: accountId1, initialBalance: new Prisma.Decimal('1000.00') },
      ]);
      prismaMock.transaction.groupBy
        .mockResolvedValueOnce([
          {
            accountId: accountId1,
            type: TransactionType.INCOME,
            _sum: { amount: new Prisma.Decimal('500.00') },
          },
          {
            accountId: null,
            type: TransactionType.EXPENSE,
            _sum: { amount: new Prisma.Decimal('80.00') },
          },
          {
            accountId: otherSpaceAccountId,
            type: TransactionType.EXPENSE,
            _sum: { amount: new Prisma.Decimal('120.00') },
          },
        ])
        .mockResolvedValueOnce([
          {
            accountId: accountId1,
            type: TransactionType.EXPENSE,
            _sum: { amount: new Prisma.Decimal('185.40') },
          },
        ]);

      const result = await service.getSpaceSummary(userId, spaceId);

      expect(result).toEqual({
        spaceId,
        name: 'Eduardo',
        type: SpaceType.PERSONAL,
        totalIncome: '500.00',
        totalExpense: '200.00',
        netResult: '300.00',
        accountsTotalBalance: '1314.60',
        withoutAccount: {
          totalIncome: '0.00',
          totalExpense: '80.00',
          netResult: '-80.00',
        },
        crossSpaceMovements: {
          usedFromOtherSpaces: '-120.00',
          usedByOtherSpaces: '-185.40',
        },
      });
    });

    it('should throw NotFoundException when space does not exist', async () => {
      spaceAccessMock.assertViewer.mockRejectedValue(new NotFoundException());

      await expect(service.getSpaceSummary(userId, spaceId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getCategoryBalancesBySpace', () => {
    it('should group by category including "Sem categoria" ordered by totalAmount desc', async () => {
      prismaMock.transaction.groupBy.mockResolvedValue([
        {
          categoryId: categoryId1,
          type: TransactionType.EXPENSE,
          _sum: { amount: new Prisma.Decimal('250.00') },
        },
        {
          categoryId: null,
          type: TransactionType.EXPENSE,
          _sum: { amount: new Prisma.Decimal('420.50') },
        },
        {
          categoryId: categoryId2,
          type: TransactionType.EXPENSE,
          _sum: { amount: new Prisma.Decimal('800.00') },
        },
      ]);
      prismaMock.category.findMany.mockResolvedValue([
        { id: categoryId1, name: 'Transporte' },
        { id: categoryId2, name: 'Moradia' },
      ]);

      const result = await service.getCategoryBalancesBySpace(userId, spaceId);

      expect(result[0].categoryName).toBe('Moradia');
      expect(result[1].categoryName).toBe('Sem categoria');
      expect(result[2].categoryName).toBe('Transporte');
    });

    it('should throw BadRequestException when startDate is greater than endDate', async () => {
      await expect(
        service.getCategoryBalancesBySpace(userId, spaceId, {
          startDate: '2026-12-31T00:00:00.000Z',
          endDate: '2026-12-01T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
