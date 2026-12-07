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
import type { TransferModel } from '../generated/prisma/models/Transfer';
import type { UserModel } from '../generated/prisma/models/User';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { ListTransfersQueryDto } from './dto/list-transfers-query.dto';
import { UpdateTransferDto } from './dto/update-transfer.dto';
import { TransfersService } from './transfers.service';

@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createTransferDto: CreateTransferDto,
  ): Promise<TransferModel> {
    return this.transfersService.create(user.id, createTransferDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
    @Query() query: ListTransfersQueryDto,
  ): Promise<TransferModel[]> {
    return this.transfersService.findAllBySpace(user.id, query.spaceId);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateTransferDto: UpdateTransferDto,
  ): Promise<TransferModel> {
    return this.transfersService.update(user.id, id, updateTransferDto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransferModel> {
    return this.transfersService.remove(user.id, id);
  }
}
