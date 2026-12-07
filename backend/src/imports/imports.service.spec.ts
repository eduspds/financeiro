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
  ImportBatchStatus,
  ImportSourceFormat,
  InvoiceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { ImportsService } from './imports.service';
import type { UploadedImportFile } from './imports.service';
import { CsvParser } from './parsers/csv.parser';
import { OfxParser } from './parsers/ofx.parser';
import { PdfParser } from './parsers/pdf.parser';

describe('ImportsService', () => {
  let service: ImportsService;
  let txMock: {
    creditCardInvoice: { upsert: jest.Mock };
    transaction: { create: jest.Mock };
    importBatch: { update: jest.Mock };
  };
  let prismaMock: {
    category: { findMany: jest.Mock; findUnique: jest.Mock };
    transaction: { findMany: jest.Mock; findFirst: jest.Mock };
    importBatch: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    importItem: { findUnique: jest.Mock; update: jest.Mock };
    $transaction: jest.Mock;
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertEditor: jest.Mock;
    assertAccountReadAccess: jest.Mock;
    assertAccountWriteAccess: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const sharedSpaceId = '22222222-2222-4222-8222-222222222222';
  const accountId = '33333333-3333-4333-8333-333333333333';
  const cardAccountId = '44444444-4444-4444-8444-444444444444';
  const creditCardId = '55555555-5555-4555-8555-555555555555';
  const categoryId = '66666666-6666-4666-8666-666666666666';
  const batchId = '77777777-7777-4777-8777-777777777777';
  const itemId = '88888888-8888-4888-8888-888888888888';

  const makeUploadFile = (
    name: string,
    content: string,
  ): UploadedImportFile => ({
    originalname: name,
    buffer: Buffer.from(content, 'utf8'),
    size: Buffer.byteLength(content, 'utf8'),
  });

  beforeEach(async () => {
    txMock = {
      creditCardInvoice: { upsert: jest.fn() },
      transaction: { create: jest.fn() },
      importBatch: { update: jest.fn() },
    };
    prismaMock = {
      category: { findMany: jest.fn(), findUnique: jest.fn() },
      transaction: { findMany: jest.fn(), findFirst: jest.fn() },
      importBatch: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      importItem: { findUnique: jest.fn(), update: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) =>
        cb(txMock),
      ),
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertEditor: jest.fn().mockResolvedValue({}),
      assertAccountReadAccess: jest
        .fn()
        .mockResolvedValue({ id: accountId, type: AccountType.CHECKING }),
      assertAccountWriteAccess: jest
        .fn()
        .mockResolvedValue({ id: accountId, type: AccountType.CHECKING }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImportsService,
        OfxParser,
        CsvParser,
        PdfParser,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<ImportsService>(ImportsService);
  });

  describe('uploadBatch', () => {
    it('should parse CSV, suggest category, detect duplicates and create PENDING_REVIEW batch', async () => {
      const csv = [
        'Data;Descrição;Valor',
        '05/12/2026;Mercado Central;-120,00',
        '06/12/2026;Padaria Pão Quente;-25,00',
      ].join('\n');

      prismaMock.category.findMany.mockResolvedValue([
        { id: categoryId, name: 'Mercado', type: TransactionType.EXPENSE },
      ]);
      prismaMock.transaction.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            description: 'PADARIA PAO QUENTE',
            type: TransactionType.EXPENSE,
            categoryId,
          },
        ]);
      prismaMock.importBatch.create.mockImplementation(
        async (args: { data: unknown }) => ({
          id: batchId,
          ...(args.data as object),
        }),
      );

      await service.uploadBatch(
        userId,
        makeUploadFile('extrato.csv', csv),
        { spaceId, accountId },
      );

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(spaceAccessMock.assertAccountWriteAccess).toHaveBeenCalledWith(
        accountId,
        userId,
      );
      const createCall = prismaMock.importBatch.create.mock.calls[0][0] as {
        data: {
          sourceFormat: ImportSourceFormat;
          status: ImportBatchStatus;
          items: {
            create: Array<{
              suggestedCategoryId: string | null;
              isDuplicate: boolean;
              selected: boolean;
            }>;
          };
        };
      };
      expect(createCall.data.sourceFormat).toBe(ImportSourceFormat.CSV);
      expect(createCall.data.items.create).toHaveLength(2);
      expect(createCall.data.items.create[0].suggestedCategoryId).toBe(
        categoryId,
      );
    });

    it('should forbid VIEWER from uploading an import file', async () => {
      spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

      await expect(
        service.uploadBatch(
          userId,
          makeUploadFile('extrato.csv', 'Data;Descrição;Valor\n05/12/2026;X;-10,00'),
          { spaceId, accountId },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateItem', () => {
    it('should validate targetSpaceId editor access and update item', async () => {
      prismaMock.importBatch.findUnique.mockResolvedValue({
        id: batchId,
        defaultSpaceId: spaceId,
        accountId,
        status: ImportBatchStatus.PENDING_REVIEW,
      });
      prismaMock.importItem.findUnique.mockResolvedValue({
        id: itemId,
        batchId,
        targetSpaceId: spaceId,
        suggestedCategoryId: null,
        type: TransactionType.EXPENSE,
        description: 'Conta de Luz',
        amount: new Prisma.Decimal('180.00'),
        date: new Date('2026-12-05T12:00:00.000Z'),
        projectRemainingInstallments: false,
        fingerprint: 'abc',
        isDuplicate: false,
        selected: true,
      });
      prismaMock.category.findUnique.mockResolvedValue({
        id: categoryId,
        spaceId: sharedSpaceId,
        type: TransactionType.EXPENSE,
      });
      prismaMock.importItem.update.mockResolvedValue({
        id: itemId,
        targetSpaceId: sharedSpaceId,
      });

      const result = await service.updateItem(userId, batchId, itemId, {
        targetSpaceId: sharedSpaceId,
        suggestedCategoryId: categoryId,
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        sharedSpaceId,
        userId,
      );
      expect(result.targetSpaceId).toBe(sharedSpaceId);
    });
  });

  describe('confirmBatch', () => {
    it('should project remaining installments across consecutive credit card invoices', async () => {
      prismaMock.importBatch.findUnique.mockResolvedValue({
        id: batchId,
        defaultSpaceId: spaceId,
        accountId: cardAccountId,
        status: ImportBatchStatus.PENDING_REVIEW,
        account: {
          id: cardAccountId,
          type: AccountType.CREDIT_CARD,
          creditCard: { id: creditCardId, closingDay: 10 },
        },
        items: [
          {
            id: itemId,
            targetSpaceId: spaceId,
            suggestedCategoryId: categoryId,
            type: TransactionType.EXPENSE,
            description: 'AMAZON BR 02/04',
            amount: new Prisma.Decimal('78.00'),
            date: new Date('2026-12-03T12:00:00.000Z'),
            installmentNumber: 2,
            totalInstallments: 4,
            projectRemainingInstallments: true,
            fingerprint: 'fp-card-1',
            selected: true,
          },
        ],
      });
      txMock.creditCardInvoice.upsert.mockResolvedValue({
        id: 'inv-1',
        status: InvoiceStatus.OPEN,
      });
      txMock.transaction.create.mockResolvedValue({ id: 'tx-card' });
      txMock.importBatch.update.mockResolvedValue({
        id: batchId,
        status: ImportBatchStatus.CONFIRMED,
      });

      const result = await service.confirmBatch(userId, batchId);

      expect(txMock.transaction.create).toHaveBeenCalledTimes(3);
      expect(result.createdTransactionsCount).toBe(3);
    });

    it('should throw BadRequestException if batch is not PENDING_REVIEW', async () => {
      prismaMock.importBatch.findUnique.mockResolvedValue({
        id: batchId,
        defaultSpaceId: spaceId,
        accountId,
        status: ImportBatchStatus.CONFIRMED,
        account: { type: AccountType.CHECKING, creditCard: null },
        items: [],
      });

      await expect(service.confirmBatch(userId, batchId)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('cancelBatch', () => {
    it('should cancel a PENDING_REVIEW batch', async () => {
      prismaMock.importBatch.findUnique.mockResolvedValue({
        id: batchId,
        defaultSpaceId: spaceId,
        accountId,
        status: ImportBatchStatus.PENDING_REVIEW,
      });
      prismaMock.importBatch.update.mockResolvedValue({
        id: batchId,
        status: ImportBatchStatus.CANCELLED,
      });

      const result = await service.cancelBatch(userId, batchId);

      expect(result.status).toBe(ImportBatchStatus.CANCELLED);
    });

    it('should throw NotFoundException when batch does not exist', async () => {
      prismaMock.importBatch.findUnique.mockResolvedValue(null);

      await expect(service.cancelBatch(userId, batchId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
