import { BadRequestException, Injectable } from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  AccountType,
  SpaceType,
  TransactionType,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { SpaceCategoryBalancesQueryDto } from './dto/space-category-balances-query.dto';
import { SpaceSummaryQueryDto } from './dto/space-summary-query.dto';

export interface AccountBalanceItem {
  accountId: string;
  name: string;
  type: AccountType;
  isActive: boolean;
  initialBalance: string;
  totalIncome: string;
  totalExpense: string;
  totalTransfersIn: string;
  totalTransfersOut: string;
  currentBalance: string;
}

export interface SpaceBalanceSummary {
  spaceId: string;
  name: string;
  type: SpaceType;
  totalIncome: string;
  totalExpense: string;
  netResult: string;
  accountsTotalBalance: string;
  withoutAccount: {
    totalIncome: string;
    totalExpense: string;
    netResult: string;
  };
  crossSpaceMovements: {
    usedFromOtherSpaces: string;
    usedByOtherSpaces: string;
  };
}

export interface CategoryBalanceItem {
  categoryId: string | null;
  categoryName: string;
  type: TransactionType;
  totalAmount: string;
}

@Injectable()
export class BalancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async getAccountBalancesBySpace(
    userId: string,
    spaceId: string,
  ): Promise<AccountBalanceItem[]> {
    await this.spaceAccess.assertViewer(spaceId, userId);

    const accounts = await this.prisma.account.findMany({
      where: { spaceId },
      orderBy: { createdAt: 'asc' },
    });

    if (accounts.length === 0) {
      return [];
    }

    const accountIds = accounts.map((account) => account.id);
    const [grouped, transfersInGroups, transfersOutGroups] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        where: {
          accountId: { in: accountIds },
        },
        _sum: {
          amount: true,
        },
      }),
      this.prisma.transfer.groupBy({
        by: ['toAccountId'],
        where: {
          toAccountId: { in: accountIds },
        },
        _sum: {
          amount: true,
        },
      }),
      this.prisma.transfer.groupBy({
        by: ['fromAccountId'],
        where: {
          fromAccountId: { in: accountIds },
        },
        _sum: {
          amount: true,
        },
      }),
    ]);

    const zero = new Prisma.Decimal('0');
    const totalsByAccount = new Map<
      string,
      { income: Prisma.Decimal; expense: Prisma.Decimal }
    >();
    const transfersInByAccount = new Map<string, Prisma.Decimal>();
    const transfersOutByAccount = new Map<string, Prisma.Decimal>();

    for (const row of grouped) {
      if (row.accountId === null || row._sum.amount === null) {
        continue;
      }
      const current = totalsByAccount.get(row.accountId) ?? {
        income: zero,
        expense: zero,
      };
      if (row.type === TransactionType.INCOME) {
        current.income = current.income.plus(row._sum.amount);
      } else {
        current.expense = current.expense.plus(row._sum.amount);
      }
      totalsByAccount.set(row.accountId, current);
    }

    for (const row of transfersInGroups) {
      if (row._sum.amount === null) {
        continue;
      }
      const current = transfersInByAccount.get(row.toAccountId) ?? zero;
      transfersInByAccount.set(row.toAccountId, current.plus(row._sum.amount));
    }

    for (const row of transfersOutGroups) {
      if (row._sum.amount === null) {
        continue;
      }
      const current = transfersOutByAccount.get(row.fromAccountId) ?? zero;
      transfersOutByAccount.set(
        row.fromAccountId,
        current.plus(row._sum.amount),
      );
    }

    return accounts.map((account) => {
      const totals = totalsByAccount.get(account.id) ?? {
        income: zero,
        expense: zero,
      };
      const transfersIn = transfersInByAccount.get(account.id) ?? zero;
      const transfersOut = transfersOutByAccount.get(account.id) ?? zero;
      const currentBalance = account.initialBalance
        .plus(totals.income)
        .minus(totals.expense)
        .plus(transfersIn)
        .minus(transfersOut);

      return {
        accountId: account.id,
        name: account.name,
        type: account.type,
        isActive: account.isActive,
        initialBalance: account.initialBalance.toFixed(2),
        totalIncome: totals.income.toFixed(2),
        totalExpense: totals.expense.toFixed(2),
        totalTransfersIn: transfersIn.toFixed(2),
        totalTransfersOut: transfersOut.toFixed(2),
        currentBalance: currentBalance.toFixed(2),
      };
    });
  }

  async getSpaceSummary(
    userId: string,
    spaceId: string,
    query?: SpaceSummaryQueryDto,
  ): Promise<SpaceBalanceSummary> {
    const dateFilter = this.buildDateFilter(query?.startDate, query?.endDate);
    const { space } = await this.spaceAccess.assertViewer(spaceId, userId);

    const accounts = await this.prisma.account.findMany({
      where: { spaceId },
      select: {
        id: true,
        initialBalance: true,
      },
    });

    const ownAccountIdList = accounts.map((account) => account.id);
    const ownAccountIds = new Set(ownAccountIdList);

    const [
      spaceTxGroups,
      externalTxOnOwnAccountsGroups,
      allTimeOwnAccountsTxGroups,
      transfersInGroups,
      transfersOutGroups,
    ] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        where: {
          spaceId,
          ...(dateFilter !== undefined ? { date: dateFilter } : {}),
        },
        _sum: { amount: true },
      }),
      ownAccountIds.size > 0
        ? this.prisma.transaction.groupBy({
            by: ['accountId', 'type'],
            where: {
              spaceId: { not: spaceId },
              accountId: { in: ownAccountIdList },
              ...(dateFilter !== undefined ? { date: dateFilter } : {}),
            },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
      dateFilter !== undefined && ownAccountIds.size > 0
        ? this.prisma.transaction.groupBy({
            by: ['accountId', 'type'],
            where: {
              accountId: { in: ownAccountIdList },
            },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
      ownAccountIds.size > 0
        ? this.prisma.transfer.groupBy({
            by: ['toAccountId'],
            where: {
              toAccountId: { in: ownAccountIdList },
            },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
      ownAccountIds.size > 0
        ? this.prisma.transfer.groupBy({
            by: ['fromAccountId'],
            where: {
              fromAccountId: { in: ownAccountIdList },
            },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
    ]);

    const zero = new Prisma.Decimal('0');
    let totalIncome = zero;
    let totalExpense = zero;
    let unassignedIncome = zero;
    let unassignedExpense = zero;
    let ownSpaceOnOwnAccountsNet = zero;
    let usedFromOtherSpaces = zero;
    let usedByOtherSpaces = zero;

    for (const row of spaceTxGroups) {
      const amount = row._sum.amount ?? zero;
      const isIncome = row.type === TransactionType.INCOME;

      if (isIncome) {
        totalIncome = totalIncome.plus(amount);
      } else {
        totalExpense = totalExpense.plus(amount);
      }

      if (row.accountId === null) {
        if (isIncome) {
          unassignedIncome = unassignedIncome.plus(amount);
        } else {
          unassignedExpense = unassignedExpense.plus(amount);
        }
      } else if (ownAccountIds.has(row.accountId)) {
        ownSpaceOnOwnAccountsNet = isIncome
          ? ownSpaceOnOwnAccountsNet.plus(amount)
          : ownSpaceOnOwnAccountsNet.minus(amount);
      } else {
        usedFromOtherSpaces = isIncome
          ? usedFromOtherSpaces.plus(amount)
          : usedFromOtherSpaces.minus(amount);
      }
    }

    for (const row of externalTxOnOwnAccountsGroups) {
      const amount = row._sum.amount ?? zero;
      usedByOtherSpaces =
        row.type === TransactionType.INCOME
          ? usedByOtherSpaces.plus(amount)
          : usedByOtherSpaces.minus(amount);
    }

    let totalTransfersIn = zero;
    for (const row of transfersInGroups) {
      totalTransfersIn = totalTransfersIn.plus(row._sum.amount ?? zero);
    }

    let totalTransfersOut = zero;
    for (const row of transfersOutGroups) {
      totalTransfersOut = totalTransfersOut.plus(row._sum.amount ?? zero);
    }

    let allTimeAccountsTxNet = zero;
    if (dateFilter !== undefined) {
      for (const row of allTimeOwnAccountsTxGroups) {
        const amount = row._sum.amount ?? zero;
        allTimeAccountsTxNet =
          row.type === TransactionType.INCOME
            ? allTimeAccountsTxNet.plus(amount)
            : allTimeAccountsTxNet.minus(amount);
      }
    } else {
      allTimeAccountsTxNet = ownSpaceOnOwnAccountsNet.plus(usedByOtherSpaces);
    }

    const accountsInitialTotal = accounts.reduce(
      (acc, account) => acc.plus(account.initialBalance),
      zero,
    );

    const netResult = totalIncome.minus(totalExpense);
    const withoutAccountNet = unassignedIncome.minus(unassignedExpense);
    const accountsTotalBalance = accountsInitialTotal
      .plus(allTimeAccountsTxNet)
      .plus(totalTransfersIn)
      .minus(totalTransfersOut);

    return {
      spaceId: space.id,
      name: space.name,
      type: space.type,
      totalIncome: totalIncome.toFixed(2),
      totalExpense: totalExpense.toFixed(2),
      netResult: netResult.toFixed(2),
      accountsTotalBalance: accountsTotalBalance.toFixed(2),
      withoutAccount: {
        totalIncome: unassignedIncome.toFixed(2),
        totalExpense: unassignedExpense.toFixed(2),
        netResult: withoutAccountNet.toFixed(2),
      },
      crossSpaceMovements: {
        usedFromOtherSpaces: usedFromOtherSpaces.toFixed(2),
        usedByOtherSpaces: usedByOtherSpaces.toFixed(2),
      },
    };
  }

  async getCategoryBalancesBySpace(
    userId: string,
    spaceId: string,
    query?: SpaceCategoryBalancesQueryDto,
  ): Promise<CategoryBalanceItem[]> {
    const dateFilter = this.buildDateFilter(query?.startDate, query?.endDate);
    await this.spaceAccess.assertViewer(spaceId, userId);

    const grouped = await this.prisma.transaction.groupBy({
      by: ['categoryId', 'type'],
      where: {
        spaceId,
        ...(query?.type !== undefined ? { type: query.type } : {}),
        ...(dateFilter !== undefined ? { date: dateFilter } : {}),
      },
      _sum: {
        amount: true,
      },
    });

    if (grouped.length === 0) {
      return [];
    }

    const categoryIds = Array.from(
      new Set(
        grouped
          .map((row) => row.categoryId)
          .filter((id): id is string => id !== null),
      ),
    );

    const categories =
      categoryIds.length > 0
        ? await this.prisma.category.findMany({
            where: { id: { in: categoryIds } },
            select: { id: true, name: true },
          })
        : [];

    const categoryNameById = new Map(
      categories.map((category) => [category.id, category.name]),
    );
    const zero = new Prisma.Decimal('0');

    const items = grouped.map((row) => {
      const amountDecimal = row._sum.amount ?? zero;
      const categoryName =
        row.categoryId !== null
          ? (categoryNameById.get(row.categoryId) ?? 'Sem categoria')
          : 'Sem categoria';

      return {
        categoryId: row.categoryId,
        categoryName,
        type: row.type,
        amountDecimal,
      };
    });

    items.sort((a, b) => {
      const amountDiff = b.amountDecimal.comparedTo(a.amountDecimal);
      if (amountDiff !== 0) {
        return amountDiff;
      }
      return a.categoryName.localeCompare(b.categoryName);
    });

    return items.map((item) => ({
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      type: item.type,
      totalAmount: item.amountDecimal.toFixed(2),
    }));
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
}
