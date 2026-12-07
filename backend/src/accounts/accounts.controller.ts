import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { UserModel } from '../generated/prisma/models/User';
import { AccountsService } from './accounts.service';
import type { AccountWithCreditCard } from './accounts.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createAccountDto: CreateAccountDto,
  ): Promise<AccountWithCreditCard> {
    return this.accountsService.create(user.id, createAccountDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
    @Query() query: ListAccountsQueryDto,
  ): Promise<AccountWithCreditCard[]> {
    return this.accountsService.findAllBySpace(user.id, query.spaceId);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateAccountDto: UpdateAccountDto,
  ): Promise<AccountWithCreditCard> {
    return this.accountsService.update(user.id, id, updateAccountDto);
  }
}
