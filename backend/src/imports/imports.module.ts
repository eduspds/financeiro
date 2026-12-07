import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';
import { CsvParser } from './parsers/csv.parser';
import { OfxParser } from './parsers/ofx.parser';
import { PdfParser } from './parsers/pdf.parser';

@Module({
  imports: [PrismaModule],
  controllers: [ImportsController],
  providers: [ImportsService, OfxParser, CsvParser, PdfParser],
})
export class ImportsModule {}
