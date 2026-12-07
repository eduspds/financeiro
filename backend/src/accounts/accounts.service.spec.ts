import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import { AccountType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { AccountsService } from './accounts.service';
import type { AccountWithCreditCard } from './accounts.service';

describe('AccountsService', () => {
  let service: AccountsService;
  let prismaMock: {
    account: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertEditor: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';

  beforeEach(async () => {
    prismaMock = {
      account: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertEditor: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<AccountsService>(AccountsService);
  });

  describe('create', () => {
    it('should create an account with explicit initialBalance, institution and isActive true', async () => {
      const now = new Date('2026-12-06T23:00:00.000Z');
      const expected: AccountWithCreditCard = {
        id: '22222222-2222-4222-8222-222222222222',
        spaceId,
        name: 'Conta Principal',
        institution: 'Nubank',
        type: AccountType.CHECKING,
        initialBalance: new Prisma.Decimal('1500.50'),
        isActive: true,
        createdAt: now,
        updatedAt: now,
        creditCard: null,
      };
      prismaMock.account.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        spaceId,
        name: 'Conta Principal',
        institution: 'Nubank',
        type: AccountType.CHECKING,
        initialBalance: '1500.50',
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      const createCall = prismaMock.account.create.mock.calls[0][0] as {
        data: {
          initialBalance: Prisma.Decimal;
          isActive: boolean;
          institution: string | null;
        };
      };
      expect(createCall.data.institution).toBe('Nubank');
      expect(createCall.data.isActive).toBe(true);
      expect(createCall.data.initialBalance.toFixed(2)).toBe('1500.50');
      expect(result).toEqual(expected);
    });

    it('should create a CREDIT_CARD account together with creditCard configuration', async () => {
      const now = new Date('2026-12-07T00:35:00.000Z');
      const accountId = '55555555-5555-4555-8555-555555555555';
      const expected: AccountWithCreditCard = {
        id: accountId,
        spaceId,
        name: 'Cartão Ourocard',
        institution: 'Banco do Brasil',
        type: AccountType.CREDIT_CARD,
        initialBalance: new Prisma.Decimal('0'),
        isActive: true,
        createdAt: now,
        updatedAt: now,
        creditCard: {
          id: '66666666-6666-4666-8666-666666666666',
          accountId,
          creditLimit: new Prisma.Decimal('5000.00'),
          closingDay: 10,
          dueDay: 17,
          createdAt: now,
          updatedAt: now,
        },
      };
      prismaMock.account.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        spaceId,
        name: 'Cartão Ourocard',
        institution: 'Banco do Brasil',
        type: AccountType.CREDIT_CARD,
        creditCard: {
          creditLimit: '5000.00',
          closingDay: 10,
          dueDay: 17,
        },
      });

      expect(result).toEqual(expected);
    });

    it('should throw BadRequestException when creditCard is provided for a non-CREDIT_CARD account', async () => {
      await expect(
        service.create(userId, {
          spaceId,
          name: 'Conta Corrente',
          type: AccountType.CHECKING,
          creditCard: {
            creditLimit: '3000.00',
            closingDay: 5,
            dueDay: 12,
          },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should propagate ForbiddenException when viewer tries to create an account', async () => {
      spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

      await expect(
        service.create(userId, {
          spaceId,
          name: 'Reserva',
          type: AccountType.VAULT,
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(prismaMock.account.create).not.toHaveBeenCalled();
    });
  });

  describe('findAllBySpace', () => {
    it('should list accounts after asserting viewer access', async () => {
      prismaMock.account.findMany.mockResolvedValue([]);

      const result = await service.findAllBySpace(userId, spaceId);

      expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(prismaMock.account.findMany).toHaveBeenCalledWith({
        where: { spaceId },
        include: { creditCard: true },
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual([]);
    });

    it('should propagate NotFoundException when space does not exist', async () => {
      spaceAccessMock.assertViewer.mockRejectedValue(new NotFoundException());

      await expect(service.findAllBySpace(userId, spaceId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    const accountId = '22222222-2222-4222-8222-222222222222';

    it('should update account and nested creditCard when editor has access', async () => {
      prismaMock.account.findUnique.mockResolvedValue({
        id: accountId,
        spaceId,
        type: AccountType.CREDIT_CARD,
        creditCard: { id: '66666666-6666-4666-8666-666666666666' },
      });
      prismaMock.account.update.mockResolvedValue({ id: accountId });

      await service.update(userId, accountId, {
        isActive: false,
        creditCard: { creditLimit: '8000.00' },
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(prismaMock.account.update).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundException when account does not exist', async () => {
      prismaMock.account.findUnique.mockResolvedValue(null);

      await expect(
        service.update(userId, accountId, { name: 'Teste' }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
