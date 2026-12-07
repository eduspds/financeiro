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
import type { BillScheduleModel } from '../generated/prisma/models/BillSchedule';
import type { BillScheduleOccurrenceModel } from '../generated/prisma/models/BillScheduleOccurrence';
import type { UserModel } from '../generated/prisma/models/User';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { MonthlySchedulesQueryDto } from './dto/monthly-schedules-query.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { UpsertScheduleOccurrenceDto } from './dto/upsert-schedule-occurrence.dto';
import { SchedulesService } from './schedules.service';
import type { MonthlyScheduleItem } from './schedules.service';

@Controller('schedules')
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createScheduleDto: CreateScheduleDto,
  ): Promise<BillScheduleModel> {
    return this.schedulesService.create(user.id, createScheduleDto);
  }

  @Get('monthly')
  async findMonthly(
    @CurrentUser() user: UserModel,
    @Query() query: MonthlySchedulesQueryDto,
  ): Promise<MonthlyScheduleItem[]> {
    return this.schedulesService.findMonthly(user.id, query);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateScheduleDto: UpdateScheduleDto,
  ): Promise<BillScheduleModel> {
    return this.schedulesService.update(user.id, id, updateScheduleDto);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BillScheduleModel> {
    return this.schedulesService.remove(user.id, id);
  }

  @Post(':id/occurrences')
  async upsertOccurrence(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertScheduleOccurrenceDto,
  ): Promise<BillScheduleOccurrenceModel> {
    return this.schedulesService.upsertOccurrence(user.id, id, dto);
  }
}
