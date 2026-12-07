import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import { AccountType, InvoiceStatus } from '../generated/prisma/enums';
import type { CreditCardModel } from '../generated/prisma/models/CreditCard';
import { PrismaService } from '../prisma/prisma.service';
import { CreditCardsService } from './credit-cards.service';

describe('CreditCardsService', () => {
  let service: CreditCardsService;
  let txMock: {
    creditCardInvoice: { upsert: jest.Mock; update: jest.Mock };
    transaction: { create: jest.Mock; deleteMany: jest.Mock };
    transfer: { create: jest.Mock };
  };
  let prismaMock: {
    category: { findUnique: jest.Mock };
    creditCard: { create: jest.Mock; findUnique: jest.Mock };
    creditCardInvoice: { findUnique: jest.Mock };
    transaction: {
      groupBy: jest.Mock;
      findMany: jest.Mock;
      aggregate: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let spaceAccessMock: {
    assertEditor: jest.Mock;
    assertAccountReadAccess: jest.Mock;
    assertAccountWriteAccess: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const cardAccountId = '22222222-2222-4222-8222-222222222222';
  const checkingAccountId = '33333333-3333-4333-8333-333333333333';
  const creditCardId = '44444444-4444-4444-8444-444444444444';
  const invoiceId1 = '66666666-6666-4666-8666-666666666666';
  const invoiceId2 = '77777777-7777-4777-8777-777777777777';

  beforeEach(async () => {
    txMock = {
      creditCardInvoice: { upsert: jest.fn(), update: jest.fn() },
      transaction: { create: jest.fn(), deleteMany: jest.fn() },
      transfer: { create: jest.fn() },
    };
    prismaMock = {
      category: { findUnique: jest.fn() },
      creditCard: { create: jest.fn(), findUnique: jest.fn() },
      creditCardInvoice: { findUnique: jest.fn() },
      transaction: {
        groupBy: jest.fn(),
        findMany: jest.fn(),
        aggregate: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) =>
        cb(txMock),
      ),
    };
    spaceAccessMock = {
      assertEditor: jest.fn().mockResolvedValue({}),
      assertAccountReadAccess: jest.fn().mockResolvedValue({}),
      assertAccountWriteAccess: jest.fn().mockResolvedValue({
        id: cardAccountId,
        type: AccountType.CREDIT_CARD,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CreditCardsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<CreditCardsService>(CreditCardsService);
  });

  describe('create', () => {
    it('should configure a credit card for a CREDIT_CARD account', async () => {
      const now = new Date('2026-12-07T00:35:00.000Z');
      const expected: CreditCardModel = {
        id: creditCardId,
        accountId: cardAccountId,
        creditLimit: new Prisma.Decimal('4000.00'),
        closingDay: 10,
        dueDay: 17,
        createdAt: now,
        updatedAt: now,
      };
      prismaMock.creditCard.findUnique.mockResolvedValue(null);
      prismaMock.creditCard.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        accountId: cardAccountId,
        creditLimit: '4000.00',
        closingDay: 10,
        dueDay: 17,
      });

      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        cardAccountId,
        userId,
      );
      expect(result).toEqual(expected);
    });

    it('should throw ConflictException when account already has a credit card', async () => {
      prismaMock.creditCard.findUnique.mockResolvedValue({ id: creditCardId });

      await expect(
        service.create(userId, {
          accountId: cardAccountId,
          creditLimit: '4000.00',
          closingDay: 10,
          dueDay: 17,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createPurchase', () => {
    it('should place purchase on/after closingDay in next month and generate installments', async () => {
      prismaMock.creditCard.findUnique.mockResolvedValue({
        id: creditCardId,
        accountId: cardAccountId,
        closingDay: 10,
      });
      txMock.creditCardInvoice.upsert
        .mockResolvedValueOnce({
          id: invoiceId1,
          creditCardId,
          referenceYear: 2027,
          referenceMonth: 1,
          status: InvoiceStatus.OPEN,
        })
        .mockResolvedValueOnce({
          id: invoiceId2,
          creditCardId,
          referenceYear: 2027,
          referenceMonth: 2,
          status: InvoiceStatus.OPEN,
        });
      txMock.transaction.create.mockResolvedValue({ id: 'tx-1' });

      const result = await service.createPurchase(userId, cardAccountId, {
        spaceId,
        description: 'Tênis',
        installmentAmount: '150.00',
        totalInstallments: 3,
        startingInstallment: 2,
        purchaseDate: '2026-12-10T18:00:00.000Z',
      });

      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        cardAccountId,
        userId,
      );
      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(result.transactions).toHaveLength(2);
    });

    it('should forbid VIEWER from creating a card purchase', async () => {
      spaceAccessMock.assertAccountWriteAccess.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        service.createPurchase(userId, cardAccountId, {
          spaceId,
          description: 'Teste',
          installmentAmount: '50.00',
          purchaseDate: '2026-12-05T12:00:00.000Z',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getCardSummary', () => {
    it('should allow read access and compute usedLimit and availableLimit', async () => {
      prismaMock.creditCard.findUnique.mockResolvedValue({
        id: creditCardId,
        accountId: cardAccountId,
        creditLimit: new Prisma.Decimal('2000.00'),
        closingDay: 10,
        dueDay: 17,
        account: { name: 'Nubank', institution: 'Nubank' },
        invoices: [
          {
            id: invoiceId1,
            creditCardId,
            referenceYear: 2026,
            referenceMonth: 12,
            status: InvoiceStatus.OPEN,
            paidAt: null,
            paidFromAccountId: null,
            transferId: null,
          },
        ],
      });
      prismaMock.transaction.groupBy.mockResolvedValue([
        { invoiceId: invoiceId1, _sum: { amount: new Prisma.Decimal('450.25') } },
      ]);

      const result = await service.getCardSummary(userId, cardAccountId);

      expect(spaceAccessMock.assertAccountReadAccess).toHaveBeenCalledWith(
        cardAccountId,
        userId,
      );
      expect(result.availableLimit).toBe('1549.75');
    });
  });

  describe('payInvoice and removeInstallmentGroup', () => {
    it('should create Transfer, mark invoice PAID and restore availableLimit', async () => {
      const paidAt = '2026-12-17T12:00:00.000Z';
      const transferId = '99999999-9999-4999-8999-999999999999';
      prismaMock.creditCard.findUnique.mockResolvedValue({
        id: creditCardId,
        accountId: cardAccountId,
        creditLimit: new Prisma.Decimal('2000.00'),
        account: { name: 'Ourocard' },
      });
      prismaMock.creditCardInvoice.findUnique.mockResolvedValue({
        id: invoiceId1,
        creditCardId,
        referenceYear: 2026,
        referenceMonth: 12,
        status: InvoiceStatus.OPEN,
        paidAt: null,
        paidFromAccountId: null,
        transferId: null,
      });
      prismaMock.transaction.aggregate
        .mockResolvedValueOnce({
          _sum: { amount: new Prisma.Decimal('600.00') },
        })
        .mockResolvedValueOnce({
          _sum: { amount: new Prisma.Decimal('150.00') },
        });
      txMock.transfer.create.mockResolvedValue({ id: transferId });
      txMock.creditCardInvoice.update.mockResolvedValue({
        id: invoiceId1,
        creditCardId,
        referenceYear: 2026,
        referenceMonth: 12,
        status: InvoiceStatus.PAID,
        paidAt: new Date(paidAt),
        paidFromAccountId: checkingAccountId,
        transferId,
      });

      const result = await service.payInvoice(
        userId,
        cardAccountId,
        invoiceId1,
        { fromAccountId: checkingAccountId, paidAt },
      );

      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        checkingAccountId,
        userId,
      );
      expect(result.availableLimit).toBe('1850.00');
    });

    it('should delete installment group when no invoice is PAID', async () => {
      const groupId = 'aaaaaaaa-aaaa-4aaa-8aaa-cccccccccccc';
      prismaMock.creditCard.findUnique.mockResolvedValue({ id: creditCardId });
      prismaMock.transaction.findMany.mockResolvedValue([
        { id: 'tx-1', invoice: { id: invoiceId1, status: InvoiceStatus.OPEN } },
      ]);
      txMock.transaction.deleteMany.mockResolvedValue({ count: 1 });

      const result = await service.removeInstallmentGroup(
        userId,
        cardAccountId,
        groupId,
      );

      expect(result.deletedCount).toBe(1);
    });

    it('should block deleting installment group with PAID invoice', async () => {
      const groupId = 'aaaaaaaa-aaaa-4aaa-8aaa-cccccccccccc';
      prismaMock.creditCard.findUnique.mockResolvedValue({ id: creditCardId });
      prismaMock.transaction.findMany.mockResolvedValue([
        { id: 'tx-1', invoice: { id: invoiceId1, status: InvoiceStatus.PAID } },
      ]);

      await expect(
        service.removeInstallmentGroup(userId, cardAccountId, groupId),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when installment group does not exist', async () => {
      const groupId = 'aaaaaaaa-aaaa-4aaa-8aaa-cccccccccccc';
      prismaMock.creditCard.findUnique.mockResolvedValue({ id: creditCardId });
      prismaMock.transaction.findMany.mockResolvedValue([]);

      await expect(
        service.removeInstallmentGroup(userId, cardAccountId, groupId),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
