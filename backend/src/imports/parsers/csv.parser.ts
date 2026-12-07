import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { ParsedImportEntry } from './parsed-import-entry.interface';

@Injectable()
export class CsvParser {
  parse(buffer: Buffer): ParsedImportEntry[] {
    const content = this.decodeBuffer(buffer).replace(/^\uFEFF/, '');
    const rawLines = content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (rawLines.length === 0) {
      return [];
    }

    const delimiter = this.detectDelimiter(rawLines[0]);
    const rows = rawLines.map((line) => this.splitCsvLine(line, delimiter));

    const headerIndexes = this.detectHeaderColumns(rows[0]);
    const startRowIndex = headerIndexes ? 1 : 0;

    const entries: ParsedImportEntry[] = [];
    for (let i = startRowIndex; i < rows.length; i += 1) {
      const row = rows[i];
      if (row.length < 2) {
        continue;
      }

      const dateCol = headerIndexes?.dateIndex ?? 0;
      const descCol = headerIndexes?.descriptionIndex ?? 1;
      const amountCol = headerIndexes?.amountIndex ?? row.length - 1;

      const rawDate = row[dateCol] ?? '';
      const rawDesc = row[descCol] ?? '';
      const rawAmount = row[amountCol] ?? '';

      const date = this.parseDate(rawDate);
      const parsedAmount = this.parseAmount(rawAmount);
      const description = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 150);

      if (!date || !parsedAmount || !description) {
        continue;
      }

      entries.push({
        date,
        description,
        amount: parsedAmount.amount,
        sign: parsedAmount.sign,
      });
    }

    return entries;
  }

  private decodeBuffer(buffer: Buffer): string {
    const utf8 = buffer.toString('utf8');
    if (utf8.includes('\uFFFD')) {
      return buffer.toString('latin1');
    }
    return utf8;
  }

  private detectDelimiter(firstLine: string): ';' | ',' {
    const semicolons = (firstLine.match(/;/g) ?? []).length;
    const commas = (firstLine.match(/,/g) ?? []).length;
    return semicolons >= commas && semicolons > 0 ? ';' : ',';
  }

  private splitCsvLine(line: string, delimiter: ';' | ','): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];

      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
        continue;
      }

      current += ch;
    }

    result.push(current.trim());
    return result;
  }

  private detectHeaderColumns(
    firstRow: string[],
  ): { dateIndex: number; descriptionIndex: number; amountIndex: number } | null {
    const normalized = firstRow.map((col) =>
      col
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''),
    );

    const dateIndex = normalized.findIndex((col) =>
      /^(data|date|dt)$/.test(col),
    );
    const descriptionIndex = normalized.findIndex((col) =>
      /(descr|title|historico|memo|lancamento|estabelecimento)/.test(col),
    );
    const amountIndex = normalized.findIndex((col) =>
      /(valor|amount|quantia|total)/.test(col),
    );

    if (dateIndex === -1 || descriptionIndex === -1 || amountIndex === -1) {
      return null;
    }

    return { dateIndex, descriptionIndex, amountIndex };
  }

  private parseDate(raw: string): Date | null {
    const trimmed = raw.trim();

    const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (brMatch) {
      const day = Number.parseInt(brMatch[1], 10);
      const month = Number.parseInt(brMatch[2], 10);
      const year = Number.parseInt(brMatch[3], 10);
      return this.buildUtcDate(year, month, day);
    }

    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const year = Number.parseInt(isoMatch[1], 10);
      const month = Number.parseInt(isoMatch[2], 10);
      const day = Number.parseInt(isoMatch[3], 10);
      return this.buildUtcDate(year, month, day);
    }

    return null;
  }

  private buildUtcDate(year: number, month: number, day: number): Date | null {
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date;
  }

  private parseAmount(
    raw: string,
  ): { amount: Prisma.Decimal; sign: 'POSITIVE' | 'NEGATIVE' } | null {
    let cleaned = raw
      .trim()
      .replace(/R\$/gi, '')
      .replace(/\s+/g, '');

    if (!cleaned) {
      return null;
    }

    // Brazilian format: -1.234,56 or 78,00
    if (/^-?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(cleaned) || /^-?\d+,\d{1,2}$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (/^-?\d{1,3}(,\d{3})*\.\d{1,2}$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    }

    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return null;
    }

    const decimal = new Prisma.Decimal(cleaned);
    if (decimal.isZero()) {
      return null;
    }

    return {
      amount: decimal.abs().toDecimalPlaces(2),
      sign: decimal.isNegative() ? 'NEGATIVE' : 'POSITIVE',
    };
  }
}
