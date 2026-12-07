import { createHash, randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  AccountType,
  ImportBatchStatus,
  ImportSourceFormat,
  InvoiceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import type { ImportBatchModel } from '../generated/prisma/models/ImportBatch';
import type { ImportItemModel } from '../generated/prisma/models/ImportItem';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateImportItemDto } from './dto/update-import-item.dto';
import { UploadImportDto } from './dto/upload-import.dto';
import { CsvParser } from './parsers/csv.parser';
import { detectInstallmentFromDescription } from './parsers/installment-detector';
import { OfxParser } from './parsers/ofx.parser';
import type { ParsedImportEntry } from './parsers/parsed-import-entry.interface';
import { PdfParser } from './parsers/pdf.parser';

export interface UploadedImportFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export type ImportBatchWithItems = Prisma.ImportBatchGetPayload<{
  include: { items: true };
}>;

export interface ConfirmImportBatchResult {
  batch: ImportBatchModel;
  createdTransactionsCount: number;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
    private readonly ofxParser: OfxParser,
    private readonly csvParser: CsvParser,
    private readonly pdfParser: PdfParser,
  ) {}

  async uploadBatch(
    userId: string,
    file: UploadedImportFile | undefined,
    dto: UploadImportDto,
  ): Promise<ImportBatchWithItems> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Import file is required and cannot be empty');
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('Import file exceeds the 5 MB limit');
    }

    const sourceFormat = this.resolveSourceFormat(file.originalname);

    await this.spaceAccess.assertEditor(dto.spaceId, userId);
    const account = await this.spaceAccess.assertAccountWriteAccess(
      dto.accountId,
      userId,
    );

    const entries = await this.parseFile(file.buffer, sourceFormat);
    if (entries.length === 0) {
      throw new BadRequestException(
        'No valid financial entries were found in the uploaded file',
      );
    }

    const isCreditCard = account.type === AccountType.CREDIT_CARD;
    const prepared = entries.map((entry) => {
      const type = this.resolveTransactionType(
        account.type,
        sourceFormat,
        entry.sign,
      );
      const installment = detectInstallmentFromDescription(
        entry.description,
        isCreditCard,
      );
      const fingerprint = this.computeFingerprint(
        account.id,
        entry.date,
        entry.amount,
        entry.description,
      );

      return {
        entry,
        type,
        installment,
        fingerprint,
      };
    });

    const uniqueFingerprints = Array.from(
      new Set(prepared.map((item) => item.fingerprint)),
    );

    const [existingTransactions, categories, historicalTransactions] =
      await Promise.all([
        this.prisma.transaction.findMany({
          where: {
            accountId: account.id,
            importedFingerprint: { in: uniqueFingerprints },
          },
          select: { importedFingerprint: true },
        }),
        this.prisma.category.findMany({
          where: { spaceId: dto.spaceId },
          select: { id: true, name: true, type: true },
        }),
        this.prisma.transaction.findMany({
          where: {
            spaceId: dto.spaceId,
            categoryId: { not: null },
          },
          select: {
            description: true,
            type: true,
            categoryId: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
      ]);

    const existingFingerprints = new Set(
      existingTransactions
        .map((tx) => tx.importedFingerprint)
        .filter((fp): fp is string => fp !== null),
    );

    const historyCategoryByKey = new Map<string, string>();
    for (const tx of historicalTransactions) {
      if (tx.categoryId === null) {
        continue;
      }
      const key = `${tx.type}|${this.normalizeText(tx.description)}`;
      if (!historyCategoryByKey.has(key)) {
        historyCategoryByKey.set(key, tx.categoryId);
      }
    }

    return this.prisma.importBatch.create({
      data: {
        defaultSpaceId: dto.spaceId,
        accountId: account.id,
        fileName: file.originalname.slice(0, 255),
        sourceFormat,
        status: ImportBatchStatus.PENDING_REVIEW,
        items: {
          create: prepared.map((item) => {
            const isDuplicate = existingFingerprints.has(item.fingerprint);
            const suggestedCategoryId = this.suggestCategoryId(
              item.type,
              item.entry.description,
              historyCategoryByKey,
              categories,
            );

            return {
              targetSpaceId: dto.spaceId,
              suggestedCategoryId,
              type: item.type,
              description: item.entry.description,
              amount: item.entry.amount,
              date: item.entry.date,
              installmentNumber: item.installment.installmentNumber,
              totalInstallments: item.installment.totalInstallments,
              projectRemainingInstallments:
                item.installment.projectRemainingInstallments,
              fingerprint: item.fingerprint,
              isDuplicate,
              selected: !isDuplicate,
            };
          }),
        },
      },
      include: {
        items: {
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
  }

  async getBatch(
    userId: string,
    batchId: string,
  ): Promise<ImportBatchWithItems> {
    const batch = await this.prisma.importBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch with id "${batchId}" not found`);
    }

    await this.spaceAccess.assertViewer(batch.defaultSpaceId, userId);
    await this.spaceAccess.assertAccountReadAccess(batch.accountId, userId);

    return batch;
  }

  async updateItem(
    userId: string,
    batchId: string,
    itemId: string,
    dto: UpdateImportItemDto,
  ): Promise<ImportItemModel> {
    const batch = await this.prisma.importBatch.findUnique({
      where: { id: batchId },
      select: { id: true, defaultSpaceId: true, accountId: true, status: true },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch with id "${batchId}" not found`);
    }

    await this.spaceAccess.assertEditor(batch.defaultSpaceId, userId);
    await this.spaceAccess.assertAccountWriteAccess(batch.accountId, userId);

    if (batch.status !== ImportBatchStatus.PENDING_REVIEW) {
      throw new BadRequestException(
        'Only PENDING_REVIEW import batches can be edited',
      );
    }

    const existingItem = await this.prisma.importItem.findUnique({
      where: { id: itemId },
    });

    if (!existingItem || existingItem.batchId !== batchId) {
      throw new NotFoundException(
        `Import item with id "${itemId}" not found in batch "${batchId}"`,
      );
    }

    const nextTargetSpaceId = dto.targetSpaceId ?? existingItem.targetSpaceId;
    if (dto.targetSpaceId !== undefined) {
      await this.spaceAccess.assertEditor(dto.targetSpaceId, userId);
    }

    const nextType = dto.type ?? existingItem.type;
    let nextCategoryId =
      dto.suggestedCategoryId !== undefined
        ? dto.suggestedCategoryId
        : existingItem.suggestedCategoryId;

    if (nextCategoryId !== null) {
      const category = await this.prisma.category.findUnique({
        where: { id: nextCategoryId },
        select: { id: true, spaceId: true, type: true },
      });

      if (!category) {
        throw new NotFoundException(
          `Category with id "${nextCategoryId}" not found`,
        );
      }

      if (category.spaceId !== nextTargetSpaceId || category.type !== nextType) {
        if (dto.suggestedCategoryId !== undefined) {
          throw new BadRequestException(
            'Category must belong to targetSpaceId and match transaction type',
          );
        }
        nextCategoryId = null;
      }
    }

    const nextDescription = dto.description ?? existingItem.description;
    const nextAmount =
      dto.amount !== undefined
        ? new Prisma.Decimal(dto.amount)
        : existingItem.amount;
    const nextDate =
      dto.date !== undefined ? new Date(dto.date) : existingItem.date;

    const fingerprintChanged =
      dto.description !== undefined ||
      dto.amount !== undefined ||
      dto.date !== undefined;

    const nextFingerprint = fingerprintChanged
      ? this.computeFingerprint(
          batch.accountId,
          nextDate,
          nextAmount,
          nextDescription,
        )
      : existingItem.fingerprint;

    let nextIsDuplicate = existingItem.isDuplicate;
    if (fingerprintChanged) {
      const duplicateTx = await this.prisma.transaction.findFirst({
        where: {
          accountId: batch.accountId,
          importedFingerprint: nextFingerprint,
        },
        select: { id: true },
      });
      nextIsDuplicate = duplicateTx !== null;
    }

    return this.prisma.importItem.update({
      where: { id: itemId },
      data: {
        targetSpaceId: nextTargetSpaceId,
        suggestedCategoryId: nextCategoryId,
        type: nextType,
        description: nextDescription,
        amount: nextAmount,
        date: nextDate,
        projectRemainingInstallments:
          dto.projectRemainingInstallments ??
          existingItem.projectRemainingInstallments,
        selected: dto.selected ?? existingItem.selected,
        fingerprint: nextFingerprint,
        isDuplicate: nextIsDuplicate,
      },
    });
  }

  async confirmBatch(
    userId: string,
    batchId: string,
  ): Promise<ConfirmImportBatchResult> {
    const batch = await this.prisma.importBatch.findUnique({
      where: { id: batchId },
      include: {
        account: {
          include: {
            creditCard: true,
          },
        },
        items: {
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch with id "${batchId}" not found`);
    }

    await this.spaceAccess.assertEditor(batch.defaultSpaceId, userId);
    await this.spaceAccess.assertAccountWriteAccess(batch.accountId, userId);

    if (batch.status !== ImportBatchStatus.PENDING_REVIEW) {
      throw new BadRequestException(
        'Only PENDING_REVIEW import batches can be confirmed',
      );
    }

    const selectedItems = batch.items.filter((item) => item.selected);
    const targetSpaceIds = Array.from(
      new Set(selectedItems.map((item) => item.targetSpaceId)),
    );
    for (const targetSpaceId of targetSpaceIds) {
      if (targetSpaceId !== batch.defaultSpaceId) {
        await this.spaceAccess.assertEditor(targetSpaceId, userId);
      }
    }

    const creditCard =
      batch.account.type === AccountType.CREDIT_CARD
        ? batch.account.creditCard
        : null;

    return this.prisma.$transaction(async (tx) => {
      let createdTransactionsCount = 0;

      for (const item of selectedItems) {
        if (creditCard !== null && item.type === TransactionType.EXPENSE) {
          const shouldProject =
            item.projectRemainingInstallments &&
            item.installmentNumber !== null &&
            item.totalInstallments !== null &&
            item.installmentNumber <= item.totalInstallments;

          const startInstallment = shouldProject
            ? (item.installmentNumber ?? 1)
            : 1;
          const endInstallment = shouldProject
            ? (item.totalInstallments ?? 1)
            : 1;
          const installmentGroupId = shouldProject ? randomUUID() : null;
          const initialCompetenceOffset =
            item.date.getUTCDate() >= creditCard.closingDay ? 1 : 0;

          for (
            let current = startInstallment;
            current <= endInstallment;
            current += 1
          ) {
            const offset = current - startInstallment;
            const { referenceYear, referenceMonth } = this.resolveInvoiceMonth(
              item.date,
              initialCompetenceOffset + offset,
            );

            const invoice = await tx.creditCardInvoice.upsert({
              where: {
                creditCardId_referenceYear_referenceMonth: {
                  creditCardId: creditCard.id,
                  referenceYear,
                  referenceMonth,
                },
              },
              update: {},
              create: {
                creditCardId: creditCard.id,
                referenceYear,
                referenceMonth,
                status: InvoiceStatus.OPEN,
              },
            });

            if (invoice.status === InvoiceStatus.PAID) {
              throw new BadRequestException(
                `Invoice ${String(referenceMonth).padStart(2, '0')}/${referenceYear} is already PAID`,
              );
            }

            const txDate = this.addMonthsUtc(item.date, offset);
            await tx.transaction.create({
              data: {
                spaceId: item.targetSpaceId,
                accountId: batch.accountId,
                categoryId: item.suggestedCategoryId,
                invoiceId: invoice.id,
                installmentGroupId,
                installmentNumber: shouldProject
                  ? current
                  : item.installmentNumber,
                totalInstallments: item.totalInstallments,
                importedFingerprint: offset === 0 ? item.fingerprint : null,
                type: TransactionType.EXPENSE,
                description: item.description,
                amount: item.amount,
                date: txDate,
              },
            });
            createdTransactionsCount += 1;
          }
        } else {
          await tx.transaction.create({
            data: {
              spaceId: item.targetSpaceId,
              accountId: batch.accountId,
              categoryId: item.suggestedCategoryId,
              importedFingerprint: item.fingerprint,
              type: item.type,
              description: item.description,
              amount: item.amount,
              date: item.date,
            },
          });
          createdTransactionsCount += 1;
        }
      }

      const confirmedBatch = await tx.importBatch.update({
        where: { id: batchId },
        data: {
          status: ImportBatchStatus.CONFIRMED,
          confirmedAt: new Date(),
        },
      });

      return {
        batch: confirmedBatch,
        createdTransactionsCount,
      };
    });
  }

  async cancelBatch(
    userId: string,
    batchId: string,
  ): Promise<ImportBatchModel> {
    const batch = await this.prisma.importBatch.findUnique({
      where: { id: batchId },
      select: { id: true, defaultSpaceId: true, accountId: true, status: true },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch with id "${batchId}" not found`);
    }

    await this.spaceAccess.assertEditor(batch.defaultSpaceId, userId);
    await this.spaceAccess.assertAccountWriteAccess(batch.accountId, userId);

    if (batch.status !== ImportBatchStatus.PENDING_REVIEW) {
      throw new BadRequestException(
        'Only PENDING_REVIEW import batches can be cancelled',
      );
    }

    return this.prisma.importBatch.update({
      where: { id: batchId },
      data: {
        status: ImportBatchStatus.CANCELLED,
      },
    });
  }

  private resolveSourceFormat(fileName: string): ImportSourceFormat {
    const ext = extname(fileName).toLowerCase();
    if (ext === '.ofx') {
      return ImportSourceFormat.OFX;
    }
    if (ext === '.csv') {
      return ImportSourceFormat.CSV;
    }
    if (ext === '.pdf') {
      return ImportSourceFormat.PDF;
    }

    throw new BadRequestException(
      'Unsupported file format. Allowed formats: .ofx, .csv, .pdf',
    );
  }

  private async parseFile(
    buffer: Buffer,
    format: ImportSourceFormat,
  ): Promise<ParsedImportEntry[]> {
    if (format === ImportSourceFormat.OFX) {
      return this.ofxParser.parse(buffer);
    }
    if (format === ImportSourceFormat.CSV) {
      return this.csvParser.parse(buffer);
    }
    return this.pdfParser.parse(buffer);
  }

  private resolveTransactionType(
    accountType: AccountType,
    sourceFormat: ImportSourceFormat,
    sign: 'POSITIVE' | 'NEGATIVE',
  ): TransactionType {
    if (
      accountType === AccountType.CREDIT_CARD &&
      sourceFormat !== ImportSourceFormat.OFX
    ) {
      return sign === 'POSITIVE'
        ? TransactionType.EXPENSE
        : TransactionType.INCOME;
    }

    return sign === 'NEGATIVE'
      ? TransactionType.EXPENSE
      : TransactionType.INCOME;
  }

  private computeFingerprint(
    accountId: string,
    date: Date,
    amount: Prisma.Decimal,
    description: string,
  ): string {
    const datePart = date.toISOString().slice(0, 10);
    const amountPart = amount.toFixed(2);
    const descPart = this.normalizeText(description);

    return createHash('sha256')
      .update(`${accountId}|${datePart}|${amountPart}|${descPart}`)
      .digest('hex');
  }

  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private suggestCategoryId(
    type: TransactionType,
    description: string,
    historyCategoryByKey: Map<string, string>,
    categories: Array<{ id: string; name: string; type: TransactionType }>,
  ): string | null {
    const normalizedDescription = this.normalizeText(description);
    const historyMatch = historyCategoryByKey.get(
      `${type}|${normalizedDescription}`,
    );

    if (historyMatch !== undefined) {
      return historyMatch;
    }

    for (const category of categories) {
      if (category.type !== type) {
        continue;
      }
      const normalizedCategoryName = this.normalizeText(category.name);
      if (
        normalizedCategoryName.length >= 3 &&
        normalizedDescription.includes(normalizedCategoryName)
      ) {
        return category.id;
      }
    }

    return null;
  }

  private resolveInvoiceMonth(
    purchaseDate: Date,
    monthsAhead: number,
  ): { referenceYear: number; referenceMonth: number } {
    const totalMonths =
      purchaseDate.getUTCFullYear() * 12 +
      purchaseDate.getUTCMonth() +
      monthsAhead;

    return {
      referenceYear: Math.floor(totalMonths / 12),
      referenceMonth: (totalMonths % 12) + 1,
    };
  }

  private addMonthsUtc(baseDate: Date, months: number): Date {
    if (months === 0) {
      return new Date(baseDate.getTime());
    }

    const totalMonths =
      baseDate.getUTCFullYear() * 12 + baseDate.getUTCMonth() + months;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonthIndex = totalMonths % 12;
    const lastDayOfTargetMonth = new Date(
      Date.UTC(targetYear, targetMonthIndex + 1, 0),
    ).getUTCDate();
    const targetDay = Math.min(baseDate.getUTCDate(), lastDayOfTargetMonth);

    return new Date(
      Date.UTC(
        targetYear,
        targetMonthIndex,
        targetDay,
        baseDate.getUTCHours(),
        baseDate.getUTCMinutes(),
        baseDate.getUTCSeconds(),
        baseDate.getUTCMilliseconds(),
      ),
    );
  }
}
