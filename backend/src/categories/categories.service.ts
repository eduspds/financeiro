import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import type { CategoryModel } from '../generated/prisma/models/Category';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createCategoryDto: CreateCategoryDto,
  ): Promise<CategoryModel> {
    await this.spaceAccess.assertEditor(createCategoryDto.spaceId, userId);

    const existing = await this.prisma.category.findFirst({
      where: {
        spaceId: createCategoryDto.spaceId,
        type: createCategoryDto.type,
        name: {
          equals: createCategoryDto.name,
          mode: 'insensitive',
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `Category "${createCategoryDto.name}" already exists for type "${createCategoryDto.type}" in this space`,
      );
    }

    return this.prisma.category.create({
      data: {
        spaceId: createCategoryDto.spaceId,
        name: createCategoryDto.name,
        type: createCategoryDto.type,
      },
    });
  }

  async findAllBySpace(
    userId: string,
    query: ListCategoriesQueryDto,
  ): Promise<CategoryModel[]> {
    await this.spaceAccess.assertViewer(query.spaceId, userId);

    return this.prisma.category.findMany({
      where: {
        spaceId: query.spaceId,
        ...(query.type !== undefined ? { type: query.type } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  async update(
    userId: string,
    id: string,
    updateCategoryDto: UpdateCategoryDto,
  ): Promise<CategoryModel> {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      select: { id: true, spaceId: true, type: true },
    });

    if (!existing) {
      throw new NotFoundException(`Category with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    const duplicate = await this.prisma.category.findFirst({
      where: {
        id: { not: id },
        spaceId: existing.spaceId,
        type: existing.type,
        name: {
          equals: updateCategoryDto.name,
          mode: 'insensitive',
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ConflictException(
        `Category "${updateCategoryDto.name}" already exists for type "${existing.type}" in this space`,
      );
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        name: updateCategoryDto.name,
      },
    });
  }

  async remove(userId: string, id: string): Promise<CategoryModel> {
    const existing = await this.prisma.category.findUnique({
      where: { id },
      select: { id: true, spaceId: true },
    });

    if (!existing) {
      throw new NotFoundException(`Category with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    const linkedTransactions = await this.prisma.transaction.count({
      where: { categoryId: id },
    });

    if (linkedTransactions > 0) {
      throw new ConflictException(
        'Cannot delete category with linked transactions',
      );
    }

    return this.prisma.category.delete({
      where: { id },
    });
  }
}
