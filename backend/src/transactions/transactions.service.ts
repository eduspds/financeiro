import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  AccountType,
  InvoiceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import type { TransactionModel } from '../generated/prisma/models/Transaction';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createTransactionDto: CreateTransactionDto,
  ): Promise<TransactionModel> {
    await this.spaceAccess.assertEditor(createTransactionDto.spaceId, userId);

    if (createTransactionDto.accountId != null) {
      await this.spaceAccess.assertAccountWriteAccess(
        createTransactionDto.accountId,
        userId,
      );
    }

    if (createTransactionDto.categoryId != null) {
      await this.ensureCategoryValidForTransaction(
        createTransactionDto.categoryId,
        createTransactionDto.spaceId,
        createTransactionDto.type,
      );
    }

    return this.prisma.transaction.create({
      data: {
        spaceId: createTransactionDto.spaceId,
        accountId: createTransactionDto.accountId ?? null,
        categoryId: createTransactionDto.categoryId ?? null,
        type: createTransactionDto.type,
        description: createTransactionDto.description,
        amount: new Prisma.Decimal(createTransactionDto.amount),
        date: new Date(createTransactionDto.date),
      },
    });
  }

  async findAllBySpace(
    userId: string,
    query: ListTransactionsQueryDto,
  ): Promise<TransactionModel[]> {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);

    await this.spaceAccess.assertViewer(query.spaceId, userId);

    return this.prisma.transaction.findMany({
      where: {
        spaceId: query.spaceId,
        ...(query.categoryId !== undefined
          ? { categoryId: query.categoryId }
          : {}),
        ...(query.type !== undefined ? { type: query.type } : {}),
        ...(dateFilter !== undefined ? { date: dateFilter } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async update(
    userId: string,
    id: string,
    updateTransactionDto: UpdateTransactionDto,
  ): Promise<TransactionModel> {
    const existing = await this.prisma.transaction.findUnique({
      where: { id },
      include: {
        invoice: {
          select: { id: true, status: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Transaction with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    if (existing.invoiceId !== null) {
      if (existing.invoice?.status === InvoiceStatus.PAID) {
        throw new BadRequestException(
          'Cannot edit a transaction belonging to a PAID credit card invoice',
        );
      }

      if (
        updateTransactionDto.accountId !== undefined &&
        updateTransactionDto.accountId !== existing.accountId
      ) {
        throw new BadRequestException(
          'Cannot change accountId of a credit card invoice transaction',
        );
      }
    }

    if (
      updateTransactionDto.accountId !== undefined &&
      updateTransactionDto.accountId !== null &&
      updateTransactionDto.accountId !== existing.accountId
    ) {
      const targetAccount = await this.spaceAccess.assertAccountWriteAccess(
        updateTransactionDto.accountId,
        userId,
      );

      if (targetAccount.type === AccountType.CREDIT_CARD) {
        throw new BadRequestException(
          'Cannot assign a transaction directly to a CREDIT_CARD account',
        );
      }
    }

    if (
      updateTransactionDto.categoryId !== undefined &&
      updateTransactionDto.categoryId !== null
    ) {
      await this.ensureCategoryValidForTransaction(
        updateTransactionDto.categoryId,
        existing.spaceId,
        existing.type,
      );
    }

    return this.prisma.transaction.update({
      where: { id },
      data: {
        ...(updateTransactionDto.accountId !== undefined
          ? { accountId: updateTransactionDto.accountId }
          : {}),
        ...(updateTransactionDto.categoryId !== undefined
          ? { categoryId: updateTransactionDto.categoryId }
          : {}),
        ...(updateTransactionDto.description !== undefined
          ? { description: updateTransactionDto.description }
          : {}),
        ...(updateTransactionDto.amount !== undefined
          ? { amount: new Prisma.Decimal(updateTransactionDto.amount) }
          : {}),
        ...(updateTransactionDto.date !== undefined
          ? { date: new Date(updateTransactionDto.date) }
          : {}),
      },
    });
  }

  async remove(userId: string, id: string): Promise<TransactionModel> {
    const existing = await this.prisma.transaction.findUnique({
      where: { id },
      include: {
        invoice: {
          select: { id: true, status: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Transaction with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    if (existing.invoiceId !== null) {
      if (existing.invoice?.status === InvoiceStatus.PAID) {
        throw new BadRequestException(
          'Cannot delete a transaction belonging to a PAID credit card invoice',
        );
      }

      if (existing.installmentGroupId !== null) {
        throw new BadRequestException(
          'Cannot delete an individual installment transaction. Use the credit card installment group deletion endpoint',
        );
      }
    }

    return this.prisma.transaction.delete({
      where: { id },
    });
  }

  private buildDateFilter(
    startDate?: string,
    endDate?: string,
  ): { gte?: Date; lte?: Date } | undefined {
    const gte = startDate !== undefined ? new Date(startDate) : undefined;
    const lte = endDate !== undefined ? new Date(endDate) : undefined;

    if (gte !== undefined && lte !== undefined && gte > lte) {
      throw new BadRequestException(
        'startDate must be earlier than or equal to endDate',
      );
    }

    if (gte === undefined && lte === undefined) {
      return undefined;
    }

    return {
      ...(gte !== undefined ? { gte } : {}),
      ...(lte !== undefined ? { lte } : {}),
    };
  }

  private async ensureCategoryValidForTransaction(
    categoryId: string,
    spaceId: string,
    type: TransactionType,
  ): Promise<void> {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, spaceId: true, type: true },
    });

    if (!category) {
      throw new NotFoundException(`Category with id "${categoryId}" not found`);
    }

    if (category.spaceId !== spaceId) {
      throw new BadRequestException(
        'Category must belong to the same space as the transaction',
      );
    }

    if (category.type !== type) {
      throw new BadRequestException(
        'Category type must match the transaction type',
      );
    }
  }
}
