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
import type { PaymentManualModel } from '../generated/prisma/models/PaymentManual';
import type { UserModel } from '../generated/prisma/models/User';
import { CreateManualDto } from './dto/create-manual.dto';
import { ListManualsQueryDto } from './dto/list-manuals-query.dto';
import { UpdateManualDto } from './dto/update-manual.dto';
import { ManualsService } from './manuals.service';

@Controller('manuals')
export class ManualsController {
  constructor(private readonly manualsService: ManualsService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createManualDto: CreateManualDto,
  ): Promise<PaymentManualModel> {
    return this.manualsService.create(user.id, createManualDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
    @Query() query: ListManualsQueryDto,
  ): Promise<PaymentManualModel[]> {
    return this.manualsService.findAllBySpace(user.id, query.spaceId);
  }

  @Get(':id')
  async findOne(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentManualModel> {
    return this.manualsService.findOne(user.id, id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateManualDto: UpdateManualDto,
  ): Promise<PaymentManualModel> {
    return this.manualsService.update(user.id, id, updateManualDto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentManualModel> {
    return this.manualsService.remove(user.id, id);
  }
}
