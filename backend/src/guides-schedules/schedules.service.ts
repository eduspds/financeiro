import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  ScheduleOccurrenceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import type { BillScheduleModel } from '../generated/prisma/models/BillSchedule';
import type { BillScheduleOccurrenceModel } from '../generated/prisma/models/BillScheduleOccurrence';
import { PrismaService } from '../prisma/prisma.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { MonthlySchedulesQueryDto } from './dto/monthly-schedules-query.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { UpsertScheduleOccurrenceDto } from './dto/upsert-schedule-occurrence.dto';
import { resolveMonthlyDueDate } from './utils/due-date-resolver';

export interface MonthlyScheduleItem {
  id: string;
  spaceId: string;
  title: string;
  estimatedAmount: string | null;
  dueDay: number;
  adjustToNextBusinessDay: boolean;
  nominalDueDate: string;
  effectiveDueDate: string;
  wasAdjusted: boolean;
  notes: string | null;
  referenceYear: number;
  referenceMonth: number;
  status: ScheduleOccurrenceStatus;
  paidAt: Date | null;
  paidAmount: string | null;
  account: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  manual: {
    id: string;
    title: string;
    accessUrl: string | null;
    instructions: string;
  } | null;
}

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createScheduleDto: CreateScheduleDto,
  ): Promise<BillScheduleModel> {
    await this.spaceAccess.assertEditor(createScheduleDto.spaceId, userId);

    await this.validateOptionalRelations(createScheduleDto.spaceId, {
      accountId: createScheduleDto.accountId,
      categoryId: createScheduleDto.categoryId,
      manualId: createScheduleDto.manualId,
    });

    return this.prisma.billSchedule.create({
      data: {
        spaceId: createScheduleDto.spaceId,
        accountId: createScheduleDto.accountId ?? null,
        categoryId: createScheduleDto.categoryId ?? null,
        manualId: createScheduleDto.manualId ?? null,
        title: createScheduleDto.title,
        estimatedAmount:
          createScheduleDto.estimatedAmount !== undefined
            ? new Prisma.Decimal(createScheduleDto.estimatedAmount)
            : null,
        dueDay: createScheduleDto.dueDay,
        adjustToNextBusinessDay:
          createScheduleDto.adjustToNextBusinessDay ?? true,
        isActive: createScheduleDto.isActive ?? true,
        notes: createScheduleDto.notes ?? null,
      },
    });
  }

  async findMonthly(
    userId: string,
    query: MonthlySchedulesQueryDto,
  ): Promise<MonthlyScheduleItem[]> {
    await this.spaceAccess.assertViewer(query.spaceId, userId);

    const schedules = await this.prisma.billSchedule.findMany({
      where: {
        spaceId: query.spaceId,
        isActive: true,
      },
      include: {
        account: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        manual: {
          select: {
            id: true,
            title: true,
            accessUrl: true,
            instructions: true,
          },
        },
        occurrences: {
          where: {
            referenceYear: query.year,
            referenceMonth: query.month,
          },
        },
      },
    });

    const items: MonthlyScheduleItem[] = schedules.map((schedule) => {
      const resolvedDates = resolveMonthlyDueDate(
        query.year,
        query.month,
        schedule.dueDay,
        schedule.adjustToNextBusinessDay,
      );
      const occurrence = schedule.occurrences[0];

      return {
        id: schedule.id,
        spaceId: schedule.spaceId,
        title: schedule.title,
        estimatedAmount:
          schedule.estimatedAmount !== null
            ? schedule.estimatedAmount.toFixed(2)
            : null,
        dueDay: schedule.dueDay,
        adjustToNextBusinessDay: schedule.adjustToNextBusinessDay,
        nominalDueDate: resolvedDates.nominalDueDate,
        effectiveDueDate: resolvedDates.effectiveDueDate,
        wasAdjusted: resolvedDates.wasAdjusted,
        notes: schedule.notes,
        referenceYear: query.year,
        referenceMonth: query.month,
        status: occurrence?.status ?? ScheduleOccurrenceStatus.PENDING,
        paidAt: occurrence?.paidAt ?? null,
        paidAmount:
          occurrence?.paidAmount !== null && occurrence?.paidAmount !== undefined
            ? occurrence.paidAmount.toFixed(2)
            : null,
        account: schedule.account,
        category: schedule.category,
        manual: schedule.manual,
      };
    });

    items.sort(
      (a, b) =>
        a.effectiveDueDate.localeCompare(b.effectiveDueDate) ||
        a.title.localeCompare(b.title),
    );

    return items;
  }

  async update(
    userId: string,
    id: string,
    updateScheduleDto: UpdateScheduleDto,
  ): Promise<BillScheduleModel> {
    const existing = await this.prisma.billSchedule.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Bill schedule with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    await this.validateOptionalRelations(existing.spaceId, {
      accountId: updateScheduleDto.accountId,
      categoryId: updateScheduleDto.categoryId,
      manualId: updateScheduleDto.manualId,
    });

    return this.prisma.billSchedule.update({
      where: { id },
      data: {
        ...(updateScheduleDto.accountId !== undefined
          ? { accountId: updateScheduleDto.accountId }
          : {}),
        ...(updateScheduleDto.categoryId !== undefined
          ? { categoryId: updateScheduleDto.categoryId }
          : {}),
        ...(updateScheduleDto.manualId !== undefined
          ? { manualId: updateScheduleDto.manualId }
          : {}),
        ...(updateScheduleDto.title !== undefined
          ? { title: updateScheduleDto.title }
          : {}),
        ...(updateScheduleDto.estimatedAmount !== undefined
          ? {
              estimatedAmount:
                updateScheduleDto.estimatedAmount !== null
                  ? new Prisma.Decimal(updateScheduleDto.estimatedAmount)
                  : null,
            }
          : {}),
        ...(updateScheduleDto.dueDay !== undefined
          ? { dueDay: updateScheduleDto.dueDay }
          : {}),
        ...(updateScheduleDto.adjustToNextBusinessDay !== undefined
          ? {
              adjustToNextBusinessDay:
                updateScheduleDto.adjustToNextBusinessDay,
            }
          : {}),
        ...(updateScheduleDto.isActive !== undefined
          ? { isActive: updateScheduleDto.isActive }
          : {}),
        ...(updateScheduleDto.notes !== undefined
          ? { notes: updateScheduleDto.notes }
          : {}),
      },
    });
  }

  async remove(userId: string, id: string): Promise<BillScheduleModel> {
    const existing = await this.prisma.billSchedule.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Bill schedule with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    return this.prisma.billSchedule.delete({
      where: { id },
    });
  }

  async upsertOccurrence(
    userId: string,
    scheduleId: string,
    dto: UpsertScheduleOccurrenceDto,
  ): Promise<BillScheduleOccurrenceModel> {
    const schedule = await this.prisma.billSchedule.findUnique({
      where: { id: scheduleId },
    });

    if (!schedule) {
      throw new NotFoundException(
        `Bill schedule with id "${scheduleId}" not found`,
      );
    }

    await this.spaceAccess.assertEditor(schedule.spaceId, userId);

    const isPaid = dto.status === ScheduleOccurrenceStatus.PAID;
    const paidAt = isPaid
      ? dto.paidAt !== undefined
        ? dto.paidAt !== null
          ? new Date(dto.paidAt)
          : null
        : new Date()
      : null;

    const paidAmount = isPaid
      ? dto.paidAmount !== undefined
        ? dto.paidAmount !== null
          ? new Prisma.Decimal(dto.paidAmount)
          : null
        : schedule.estimatedAmount
      : null;

    return this.prisma.billScheduleOccurrence.upsert({
      where: {
        scheduleId_referenceYear_referenceMonth: {
          scheduleId,
          referenceYear: dto.referenceYear,
          referenceMonth: dto.referenceMonth,
        },
      },
      update: {
        status: dto.status,
        paidAt,
        paidAmount,
      },
      create: {
        scheduleId,
        referenceYear: dto.referenceYear,
        referenceMonth: dto.referenceMonth,
        status: dto.status,
        paidAt,
        paidAmount,
      },
    });
  }

  private async validateOptionalRelations(
    spaceId: string,
    refs: {
      accountId?: string | null;
      categoryId?: string | null;
      manualId?: string | null;
    },
  ): Promise<void> {
    if (refs.accountId !== undefined && refs.accountId !== null) {
      const account = await this.prisma.account.findUnique({
        where: { id: refs.accountId },
        select: { id: true, spaceId: true },
      });

      if (!account) {
        throw new NotFoundException(
          `Account with id "${refs.accountId}" not found`,
        );
      }

      if (account.spaceId !== spaceId) {
        throw new BadRequestException(
          'Account must belong to the same space as the schedule',
        );
      }
    }

    if (refs.categoryId !== undefined && refs.categoryId !== null) {
      const category = await this.prisma.category.findUnique({
        where: { id: refs.categoryId },
        select: { id: true, spaceId: true, type: true },
      });

      if (!category) {
        throw new NotFoundException(
          `Category with id "${refs.categoryId}" not found`,
        );
      }

      if (category.spaceId !== spaceId) {
        throw new BadRequestException(
          'Category must belong to the same space as the schedule',
        );
      }

      if (category.type !== TransactionType.EXPENSE) {
        throw new BadRequestException(
          'Bill schedules only accept EXPENSE categories',
        );
      }
    }

    if (refs.manualId !== undefined && refs.manualId !== null) {
      const manual = await this.prisma.paymentManual.findUnique({
        where: { id: refs.manualId },
        select: { id: true, spaceId: true },
      });

      if (!manual) {
        throw new NotFoundException(
          `Payment manual with id "${refs.manualId}" not found`,
        );
      }

      if (manual.spaceId !== spaceId) {
        throw new BadRequestException(
          'Payment manual must belong to the same space as the schedule',
        );
      }
    }
  }
}
