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
import type { TransactionModel } from '../generated/prisma/models/Transaction';
import type { UserModel } from '../generated/prisma/models/User';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createTransactionDto: CreateTransactionDto,
  ): Promise<TransactionModel> {
    return this.transactionsService.create(user.id, createTransactionDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
    @Query() query: ListTransactionsQueryDto,
  ): Promise<TransactionModel[]> {
    return this.transactionsService.findAllBySpace(user.id, query);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateTransactionDto: UpdateTransactionDto,
  ): Promise<TransactionModel> {
    return this.transactionsService.update(user.id, id, updateTransactionDto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionModel> {
    return this.transactionsService.remove(user.id, id);
  }
}
