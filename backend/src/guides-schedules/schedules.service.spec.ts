import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  ScheduleOccurrenceStatus,
  TransactionType,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { SchedulesService } from './schedules.service';

describe('SchedulesService', () => {
  let service: SchedulesService;
  let prismaMock: {
    account: { findUnique: jest.Mock };
    category: { findUnique: jest.Mock };
    paymentManual: { findUnique: jest.Mock };
    billSchedule: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    billScheduleOccurrence: {
      upsert: jest.Mock;
    };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertEditor: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const accountId = '22222222-2222-4222-8222-222222222222';
  const categoryId = '33333333-3333-4333-8333-333333333333';
  const manualId = '44444444-4444-4444-8444-444444444444';
  const scheduleId = '55555555-5555-4555-8555-555555555555';

  beforeEach(async () => {
    prismaMock = {
      account: { findUnique: jest.fn() },
      category: { findUnique: jest.fn() },
      paymentManual: { findUnique: jest.fn() },
      billSchedule: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      billScheduleOccurrence: {
        upsert: jest.fn(),
      },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertEditor: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<SchedulesService>(SchedulesService);
  });

  it('should create a bill schedule validating same-space relations and Prisma.Decimal amount', async () => {
    prismaMock.account.findUnique.mockResolvedValue({ id: accountId, spaceId });
    prismaMock.category.findUnique.mockResolvedValue({
      id: categoryId,
      spaceId,
      type: TransactionType.EXPENSE,
    });
    prismaMock.paymentManual.findUnique.mockResolvedValue({
      id: manualId,
      spaceId,
    });
    prismaMock.billSchedule.create.mockResolvedValue({ id: scheduleId });

    await service.create(userId, {
      spaceId,
      accountId,
      categoryId,
      manualId,
      title: 'Condomínio',
      estimatedAmount: '650.00',
      dueDay: 10,
    });

    const createCall = prismaMock.billSchedule.create.mock.calls[0][0] as {
      data: {
        estimatedAmount: Prisma.Decimal;
        adjustToNextBusinessDay: boolean;
      };
    };
    expect(createCall.data.estimatedAmount).toBeInstanceOf(Prisma.Decimal);
    expect(createCall.data.estimatedAmount.toFixed(2)).toBe('650.00');
    expect(createCall.data.adjustToNextBusinessDay).toBe(true);
  });

  it('should reject INCOME category in bill schedule', async () => {
    prismaMock.category.findUnique.mockResolvedValue({
      id: categoryId,
      spaceId,
      type: TransactionType.INCOME,
    });

    await expect(
      service.create(userId, {
        spaceId,
        categoryId,
        title: 'Condomínio',
        dueDay: 10,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should return monthly schedules with business day adjustment, manual info and sorted effectiveDueDate', async () => {
    // December 2026: day 6 is Sunday (adjusts to 2026-12-07), day 5 is Saturday (without adjustment stays 2026-12-05)
    prismaMock.billSchedule.findMany.mockResolvedValue([
      {
        id: 'sch-sun',
        spaceId,
        title: 'Internet',
        estimatedAmount: new Prisma.Decimal('120.00'),
        dueDay: 6,
        adjustToNextBusinessDay: true,
        notes: null,
        account: { id: accountId, name: 'Conta Casa' },
        category: { id: categoryId, name: 'Moradia' },
        manual: {
          id: manualId,
          title: 'Portal Vivo',
          accessUrl: 'https://vivo.com.br',
          instructions: 'Baixar fatura PDF',
        },
        occurrences: [],
      },
      {
        id: 'sch-sat',
        spaceId,
        title: 'Água',
        estimatedAmount: new Prisma.Decimal('85.50'),
        dueDay: 5,
        adjustToNextBusinessDay: false,
        notes: 'Débito automático',
        account: null,
        category: null,
        manual: null,
        occurrences: [
          {
            status: ScheduleOccurrenceStatus.PAID,
            paidAt: new Date('2026-12-05T14:00:00.000Z'),
            paidAmount: new Prisma.Decimal('85.50'),
          },
        ],
      },
    ]);

    const result = await service.findMonthly(userId, {
      spaceId,
      year: 2026,
      month: 12,
    });

    expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(spaceId, userId);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: 'sch-sat',
      nominalDueDate: '2026-12-05',
      effectiveDueDate: '2026-12-05',
      wasAdjusted: false,
      status: ScheduleOccurrenceStatus.PAID,
      paidAmount: '85.50',
    });
    expect(result[1]).toMatchObject({
      id: 'sch-sun',
      nominalDueDate: '2026-12-06',
      effectiveDueDate: '2026-12-07',
      wasAdjusted: true,
      status: ScheduleOccurrenceStatus.PENDING,
      estimatedAmount: '120.00',
      manual: {
        id: manualId,
        title: 'Portal Vivo',
      },
    });
  });

  it('should upsert occurrence as PAID using estimatedAmount fallback and clear paid fields on PENDING', async () => {
    prismaMock.billSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      spaceId,
      estimatedAmount: new Prisma.Decimal('200.00'),
    });
    prismaMock.billScheduleOccurrence.upsert.mockResolvedValue({
      id: 'occ-1',
      status: ScheduleOccurrenceStatus.PAID,
    });

    await service.upsertOccurrence(userId, scheduleId, {
      referenceYear: 2026,
      referenceMonth: 12,
      status: ScheduleOccurrenceStatus.PAID,
    });

    const paidUpsert = prismaMock.billScheduleOccurrence.upsert.mock
      .calls[0][0] as {
      create: { paidAmount: Prisma.Decimal | null; paidAt: Date | null };
    };
    expect(paidUpsert.create.paidAmount?.toFixed(2)).toBe('200.00');
    expect(paidUpsert.create.paidAt).toBeInstanceOf(Date);

    await service.upsertOccurrence(userId, scheduleId, {
      referenceYear: 2026,
      referenceMonth: 12,
      status: ScheduleOccurrenceStatus.PENDING,
    });

    const resetUpsert = prismaMock.billScheduleOccurrence.upsert.mock
      .calls[1][0] as {
      update: { paidAmount: Prisma.Decimal | null; paidAt: Date | null };
    };
    expect(resetUpsert.update.paidAmount).toBeNull();
    expect(resetUpsert.update.paidAt).toBeNull();
  });

  it('should forbid VIEWER from updating schedule or occurrence', async () => {
    prismaMock.billSchedule.findUnique.mockResolvedValue({
      id: scheduleId,
      spaceId,
    });
    spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

    await expect(
      service.update(userId, scheduleId, { title: 'Novo' }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.upsertOccurrence(userId, scheduleId, {
        referenceYear: 2026,
        referenceMonth: 12,
        status: ScheduleOccurrenceStatus.SKIPPED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw NotFoundException when schedule does not exist', async () => {
    prismaMock.billSchedule.findUnique.mockResolvedValue(null);

    await expect(service.remove(userId, scheduleId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
