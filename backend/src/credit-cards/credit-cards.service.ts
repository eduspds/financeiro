import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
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
import type { CreditCardModel } from '../generated/prisma/models/CreditCard';
import type { CreditCardInvoiceModel } from '../generated/prisma/models/CreditCardInvoice';
import type { TransactionModel } from '../generated/prisma/models/Transaction';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCardPurchaseDto } from './dto/create-card-purchase.dto';
import { CreateCreditCardDto } from './dto/create-credit-card.dto';
import { PayInvoiceDto } from './dto/pay-invoice.dto';

export interface CreditCardInvoiceSummary {
  id: string;
  creditCardId: string;
  referenceYear: number;
  referenceMonth: number;
  status: InvoiceStatus;
  totalAmount: string;
  paidAt: Date | null;
  paidFromAccountId: string | null;
  transferId: string | null;
}

export interface CreditCardSummary {
  id: string;
  accountId: string;
  accountName: string;
  institution: string | null;
  creditLimit: string;
  usedLimit: string;
  availableLimit: string;
  closingDay: number;
  dueDay: number;
  invoices: CreditCardInvoiceSummary[];
}

export interface InvoiceDetails {
  invoice: CreditCardInvoiceSummary;
  transactions: TransactionModel[];
}

export interface PayInvoiceResult {
  invoice: CreditCardInvoiceSummary;
  usedLimit: string;
  availableLimit: string;
}

export interface CreateCardPurchaseResult {
  installmentGroupId: string | null;
  transactions: TransactionModel[];
}

export interface DeleteInstallmentGroupResult {
  installmentGroupId: string;
  deletedCount: number;
}

@Injectable()
export class CreditCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createCreditCardDto: CreateCreditCardDto,
  ): Promise<CreditCardModel> {
    const account = await this.spaceAccess.assertAccountWriteAccess(
      createCreditCardDto.accountId,
      userId,
    );

    if (account.type !== AccountType.CREDIT_CARD) {
      throw new BadRequestException(
        'Credit card configuration is only allowed for CREDIT_CARD accounts',
      );
    }

    const existingCard = await this.prisma.creditCard.findUnique({
      where: { accountId: createCreditCardDto.accountId },
      select: { id: true },
    });

    if (existingCard !== null) {
      throw new ConflictException(
        `Account "${createCreditCardDto.accountId}" already has a credit card configured`,
      );
    }

    return this.prisma.creditCard.create({
      data: {
        accountId: createCreditCardDto.accountId,
        creditLimit: new Prisma.Decimal(createCreditCardDto.creditLimit),
        closingDay: createCreditCardDto.closingDay,
        dueDay: createCreditCardDto.dueDay,
      },
    });
  }

  async createPurchase(
    userId: string,
    accountId: string,
    dto: CreateCardPurchaseDto,
  ): Promise<CreateCardPurchaseResult> {
    const totalInstallments = dto.totalInstallments ?? 1;
    const startingInstallment = dto.startingInstallment ?? 1;

    if (startingInstallment > totalInstallments) {
      throw new BadRequestException(
        'startingInstallment cannot be greater than totalInstallments',
      );
    }

    await this.spaceAccess.assertAccountWriteAccess(accountId, userId);
    await this.spaceAccess.assertEditor(dto.spaceId, userId);

    const card = await this.prisma.creditCard.findUnique({
      where: { accountId },
    });

    if (!card) {
      throw new NotFoundException(
        `Credit card for account "${accountId}" not found`,
      );
    }

    if (dto.categoryId != null) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
        select: { id: true, spaceId: true, type: true },
      });

      if (!category) {
        throw new NotFoundException(
          `Category with id "${dto.categoryId}" not found`,
        );
      }

      if (category.spaceId !== dto.spaceId) {
        throw new BadRequestException(
          'Category must belong to the same space as the purchase',
        );
      }

      if (category.type !== TransactionType.EXPENSE) {
        throw new BadRequestException(
          'Card purchases only accept EXPENSE categories',
        );
      }
    }

    const purchaseDate = new Date(dto.purchaseDate);
    const initialCompetenceOffset =
      purchaseDate.getUTCDate() >= card.closingDay ? 1 : 0;
    const installmentGroupId = totalInstallments > 1 ? randomUUID() : null;
    const installmentAmount = new Prisma.Decimal(dto.installmentAmount);

    const transactions = await this.prisma.$transaction(async (tx) => {
      const created: TransactionModel[] = [];

      for (
        let installmentNumber = startingInstallment;
        installmentNumber <= totalInstallments;
        installmentNumber += 1
      ) {
        const installmentOffset = installmentNumber - startingInstallment;
        const { referenceYear, referenceMonth } = this.resolveInvoiceMonth(
          purchaseDate,
          initialCompetenceOffset + installmentOffset,
        );

        const invoice = await tx.creditCardInvoice.upsert({
          where: {
            creditCardId_referenceYear_referenceMonth: {
              creditCardId: card.id,
              referenceYear,
              referenceMonth,
            },
          },
          update: {},
          create: {
            creditCardId: card.id,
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

        const txDate = this.addMonthsUtc(purchaseDate, installmentOffset);
        const transaction = await tx.transaction.create({
          data: {
            spaceId: dto.spaceId,
            accountId,
            categoryId: dto.categoryId ?? null,
            invoiceId: invoice.id,
            installmentGroupId,
            installmentNumber,
            totalInstallments,
            type: TransactionType.EXPENSE,
            description: dto.description,
            amount: installmentAmount,
            date: txDate,
          },
        });

        created.push(transaction);
      }

      return created;
    });

    return {
      installmentGroupId,
      transactions,
    };
  }

  async getCardSummary(
    userId: string,
    accountId: string,
  ): Promise<CreditCardSummary> {
    await this.spaceAccess.assertAccountReadAccess(accountId, userId);

    const card = await this.prisma.creditCard.findUnique({
      where: { accountId },
      include: {
        account: {
          select: {
            name: true,
            institution: true,
          },
        },
        invoices: {
          orderBy: [{ referenceYear: 'asc' }, { referenceMonth: 'asc' }],
        },
      },
    });

    if (!card) {
      throw new NotFoundException(
        `Credit card for account "${accountId}" not found`,
      );
    }

    const zero = new Prisma.Decimal('0');
    const invoiceIds = card.invoices.map((invoice) => invoice.id);
    const grouped =
      invoiceIds.length > 0
        ? await this.prisma.transaction.groupBy({
            by: ['invoiceId'],
            where: {
              invoiceId: { in: invoiceIds },
            },
            _sum: {
              amount: true,
            },
          })
        : [];

    const totalByInvoiceId = new Map<string, Prisma.Decimal>();
    for (const row of grouped) {
      if (row.invoiceId !== null && row._sum.amount !== null) {
        totalByInvoiceId.set(row.invoiceId, row._sum.amount);
      }
    }

    let usedLimit = zero;
    const invoices: CreditCardInvoiceSummary[] = card.invoices.map(
      (invoice) => {
        const total = totalByInvoiceId.get(invoice.id) ?? zero;
        if (invoice.status !== InvoiceStatus.PAID) {
          usedLimit = usedLimit.plus(total);
        }

        return this.toInvoiceSummary(invoice, total);
      },
    );

    const availableLimit = card.creditLimit.minus(usedLimit);

    return {
      id: card.id,
      accountId: card.accountId,
      accountName: card.account.name,
      institution: card.account.institution,
      creditLimit: card.creditLimit.toFixed(2),
      usedLimit: usedLimit.toFixed(2),
      availableLimit: availableLimit.toFixed(2),
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      invoices,
    };
  }

  async getInvoiceDetails(
    userId: string,
    accountId: string,
    invoiceId: string,
  ): Promise<InvoiceDetails> {
    await this.spaceAccess.assertAccountReadAccess(accountId, userId);

    const card = await this.prisma.creditCard.findUnique({
      where: { accountId },
      select: { id: true },
    });

    if (!card) {
      throw new NotFoundException(
        `Credit card for account "${accountId}" not found`,
      );
    }

    const invoice = await this.prisma.creditCardInvoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice || invoice.creditCardId !== card.id) {
      throw new NotFoundException(
        `Invoice with id "${invoiceId}" not found for this credit card`,
      );
    }

    const transactions = await this.prisma.transaction.findMany({
      where: { invoiceId },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    const totalAmount = transactions.reduce(
      (acc, tx) => acc.plus(tx.amount),
      new Prisma.Decimal('0'),
    );

    return {
      invoice: this.toInvoiceSummary(invoice, totalAmount),
      transactions,
    };
  }

  async payInvoice(
    userId: string,
    accountId: string,
    invoiceId: string,
    dto: PayInvoiceDto,
  ): Promise<PayInvoiceResult> {
    if (dto.fromAccountId === accountId) {
      throw new BadRequestException(
        'Payment source account cannot be the credit card account itself',
      );
    }

    await this.spaceAccess.assertAccountWriteAccess(accountId, userId);
    await this.spaceAccess.assertAccountWriteAccess(dto.fromAccountId, userId);

    const card = await this.prisma.creditCard.findUnique({
      where: { accountId },
      include: {
        account: {
          select: { name: true },
        },
      },
    });

    if (!card) {
      throw new NotFoundException(
        `Credit card for account "${accountId}" not found`,
      );
    }

    const invoice = await this.prisma.creditCardInvoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice || invoice.creditCardId !== card.id) {
      throw new NotFoundException(
        `Invoice with id "${invoiceId}" not found for this credit card`,
      );
    }

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already PAID');
    }

    const invoiceAggregate = await this.prisma.transaction.aggregate({
      where: { invoiceId },
      _sum: { amount: true },
    });

    const zero = new Prisma.Decimal('0');
    const totalAmount = invoiceAggregate._sum.amount ?? zero;

    if (totalAmount.lte(zero)) {
      throw new BadRequestException(
        'Cannot pay an invoice with zero total amount',
      );
    }

    const paidAtDate = new Date(dto.paidAt);
    const monthLabel = String(invoice.referenceMonth).padStart(2, '0');
    const transferDescription = `Pagamento fatura ${monthLabel}/${invoice.referenceYear} - ${card.account.name}`;

    const updatedInvoice = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          fromAccountId: dto.fromAccountId,
          toAccountId: accountId,
          amount: totalAmount,
          description: transferDescription,
          date: paidAtDate,
        },
      });

      return tx.creditCardInvoice.update({
        where: { id: invoiceId },
        data: {
          status: InvoiceStatus.PAID,
          paidAt: paidAtDate,
          paidFromAccountId: dto.fromAccountId,
          transferId: transfer.id,
        },
      });
    });

    const remainingAggregate = await this.prisma.transaction.aggregate({
      where: {
        invoice: {
          creditCardId: card.id,
          status: { not: InvoiceStatus.PAID },
        },
      },
      _sum: { amount: true },
    });

    const usedLimit = remainingAggregate._sum.amount ?? zero;
    const availableLimit = card.creditLimit.minus(usedLimit);

    return {
      invoice: this.toInvoiceSummary(updatedInvoice, totalAmount),
      usedLimit: usedLimit.toFixed(2),
      availableLimit: availableLimit.toFixed(2),
    };
  }

  async removeInstallmentGroup(
    userId: string,
    accountId: string,
    installmentGroupId: string,
  ): Promise<DeleteInstallmentGroupResult> {
    await this.spaceAccess.assertAccountWriteAccess(accountId, userId);

    const card = await this.prisma.creditCard.findUnique({
      where: { accountId },
      select: { id: true },
    });

    if (!card) {
      throw new NotFoundException(
        `Credit card for account "${accountId}" not found`,
      );
    }

    const groupTransactions = await this.prisma.transaction.findMany({
      where: {
        accountId,
        installmentGroupId,
      },
      include: {
        invoice: {
          select: { id: true, status: true },
        },
      },
    });

    if (groupTransactions.length === 0) {
      throw new NotFoundException(
        `Installment group "${installmentGroupId}" not found for this credit card`,
      );
    }

    const hasPaidInvoice = groupTransactions.some(
      (tx) => tx.invoice?.status === InvoiceStatus.PAID,
    );

    if (hasPaidInvoice) {
      throw new BadRequestException(
        'Cannot delete an installment group that has transactions in a PAID invoice',
      );
    }

    const deleted = await this.prisma.$transaction(async (tx) =>
      tx.transaction.deleteMany({
        where: {
          accountId,
          installmentGroupId,
        },
      }),
    );

    return {
      installmentGroupId,
      deletedCount: deleted.count,
    };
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

  private toInvoiceSummary(
    invoice: CreditCardInvoiceModel,
    totalAmount: Prisma.Decimal,
  ): CreditCardInvoiceSummary {
    return {
      id: invoice.id,
      creditCardId: invoice.creditCardId,
      referenceYear: invoice.referenceYear,
      referenceMonth: invoice.referenceMonth,
      status: invoice.status,
      totalAmount: totalAmount.toFixed(2),
      paidAt: invoice.paidAt,
      paidFromAccountId: invoice.paidFromAccountId,
      transferId: invoice.transferId,
    };
  }
}
