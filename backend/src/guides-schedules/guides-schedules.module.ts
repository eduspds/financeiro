import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ManualsController } from './manuals.controller';
import { ManualsService } from './manuals.service';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';

@Module({
  imports: [PrismaModule],
  controllers: [ManualsController, SchedulesController],
  providers: [ManualsService, SchedulesService],
})
export class GuidesSchedulesModule {}
