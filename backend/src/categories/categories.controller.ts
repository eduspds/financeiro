import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CategoryModel } from '../generated/prisma/models/Category';
import type { UserModel } from '../generated/prisma/models/User';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ListCategoriesQueryDto } from './dto/list-categories-query.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createCategoryDto: CreateCategoryDto,
  ): Promise<CategoryModel> {
    return this.categoriesService.create(user.id, createCategoryDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
    @Query() query: ListCategoriesQueryDto,
  ): Promise<CategoryModel[]> {
    return this.categoriesService.findAllBySpace(user.id, query);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
  ): Promise<CategoryModel> {
    return this.categoriesService.update(user.id, id, updateCategoryDto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CategoryModel> {
    return this.categoriesService.remove(user.id, id);
  }
}
