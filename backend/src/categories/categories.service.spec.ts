import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SpaceAccessService } from '../auth/space-access.service';
import { TransactionType } from '../generated/prisma/enums';
import type { CategoryModel } from '../generated/prisma/models/Category';
import { PrismaService } from '../prisma/prisma.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prismaMock: {
    category: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    transaction: {
      count: jest.Mock;
    };
  };
  let spaceAccessMock: {
    assertViewer: jest.Mock;
    assertEditor: jest.Mock;
  };

  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const spaceId = '11111111-1111-4111-8111-111111111111';
  const categoryId = '22222222-2222-4222-8222-222222222222';

  beforeEach(async () => {
    prismaMock = {
      category: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      transaction: {
        count: jest.fn(),
      },
    };
    spaceAccessMock = {
      assertViewer: jest.fn().mockResolvedValue({}),
      assertEditor: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SpaceAccessService, useValue: spaceAccessMock },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  describe('create', () => {
    it('should create a category when editor has access and no duplicate exists', async () => {
      const now = new Date('2026-12-07T00:20:00.000Z');
      const expected: CategoryModel = {
        id: categoryId,
        spaceId,
        name: 'Alimentação',
        type: TransactionType.EXPENSE,
        createdAt: now,
        updatedAt: now,
      };
      prismaMock.category.findFirst.mockResolvedValue(null);
      prismaMock.category.create.mockResolvedValue(expected);

      const result = await service.create(userId, {
        spaceId,
        name: 'Alimentação',
        type: TransactionType.EXPENSE,
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(result).toEqual(expected);
    });

    it('should throw ConflictException on duplicate category (case-insensitive)', async () => {
      prismaMock.category.findFirst.mockResolvedValue({ id: categoryId });

      await expect(
        service.create(userId, {
          spaceId,
          name: 'alimentação',
          type: TransactionType.EXPENSE,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should propagate ForbiddenException when viewer tries to create category', async () => {
      spaceAccessMock.assertEditor.mockRejectedValue(new ForbiddenException());

      await expect(
        service.create(userId, {
          spaceId,
          name: 'Salário',
          type: TransactionType.INCOME,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findAllBySpace', () => {
    it('should list categories filtered by type when provided', async () => {
      prismaMock.category.findMany.mockResolvedValue([]);

      await service.findAllBySpace(userId, {
        spaceId,
        type: TransactionType.EXPENSE,
      });

      expect(spaceAccessMock.assertViewer).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(prismaMock.category.findMany).toHaveBeenCalledWith({
        where: { spaceId, type: TransactionType.EXPENSE },
        orderBy: [{ type: 'asc' }, { name: 'asc' }],
      });
    });
  });

  describe('update and remove', () => {
    it('should update category name when no duplicate exists', async () => {
      prismaMock.category.findUnique.mockResolvedValue({
        id: categoryId,
        spaceId,
        type: TransactionType.EXPENSE,
      });
      prismaMock.category.findFirst.mockResolvedValue(null);
      prismaMock.category.update.mockResolvedValue({
        id: categoryId,
        name: 'Mercado',
      });

      const result = await service.update(userId, categoryId, {
        name: 'Mercado',
      });

      expect(spaceAccessMock.assertEditor).toHaveBeenCalledWith(
        spaceId,
        userId,
      );
      expect(result.name).toBe('Mercado');
    });

    it('should delete category when it has no linked transactions', async () => {
      prismaMock.category.findUnique.mockResolvedValue({
        id: categoryId,
        spaceId,
      });
      prismaMock.transaction.count.mockResolvedValue(0);
      prismaMock.category.delete.mockResolvedValue({ id: categoryId });

      const result = await service.remove(userId, categoryId);
      expect(result.id).toBe(categoryId);
    });

    it('should throw ConflictException when deleting category with linked transactions', async () => {
      prismaMock.category.findUnique.mockResolvedValue({
        id: categoryId,
        spaceId,
      });
      prismaMock.transaction.count.mockResolvedValue(2);

      await expect(service.remove(userId, categoryId)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should throw NotFoundException when category does not exist', async () => {
      prismaMock.category.findUnique.mockResolvedValue(null);

      await expect(service.remove(userId, categoryId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
