import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { ParsedImportEntry } from './parsed-import-entry.interface';

type PdfTextExtractor = (buffer: Buffer) => Promise<string>;

const defaultExtractPdfText: PdfTextExtractor = async (buffer: Buffer) => {
  // Import internal implementation directly to avoid pdf-parse index.js debug mode
  const pdfParseFn = require('pdf-parse/lib/pdf-parse.js') as (
    dataBuffer: Buffer,
  ) => Promise<{ text: string }>;
  const data = await pdfParseFn(buffer);
  return data.text ?? '';
};

const MONTH_ABBR: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  FEB: 2,
  MAR: 3,
  ABR: 4,
  APR: 4,
  MAI: 5,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  AUG: 8,
  SET: 9,
  SEP: 9,
  OUT: 10,
  OCT: 10,
  NOV: 11,
  DEZ: 12,
  DEC: 12,
};

@Injectable()
export class PdfParser {
  async parse(
    buffer: Buffer,
    extractText: PdfTextExtractor = defaultExtractPdfText,
  ): Promise<ParsedImportEntry[]> {
    const text = await extractText(buffer);
    return this.parseText(text);
  }

  parseText(text: string): ParsedImportEntry[] {
    const inferredYear = this.inferYear(text);
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 0);

    const entries: ParsedImportEntry[] = [];

    for (const line of lines) {
      if (this.shouldIgnoreLine(line)) {
        continue;
      }

      const parsedDate = this.extractLeadingDate(line, inferredYear);
      if (!parsedDate) {
        continue;
      }

      const parsedAmount = this.extractTrailingAmount(parsedDate.remainder);
      if (!parsedAmount) {
        continue;
      }

      const description = parsedAmount.description
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 150);

      if (!description) {
        continue;
      }

      entries.push({
        date: parsedDate.date,
        description,
        amount: parsedAmount.amount,
        sign: parsedAmount.sign,
      });
    }

    return entries;
  }

  private inferYear(text: string): number {
    const match = text.match(/\b(20\d{2})\b/);
    if (match) {
      return Number.parseInt(match[1], 10);
    }
    return new Date().getUTCFullYear();
  }

  private shouldIgnoreLine(line: string): boolean {
    return /^(saldo anterior|saldo atual|saldo final|total da fatura|pagamento mínimo|limite total)/i.test(
      line,
    );
  }

  private extractLeadingDate(
    line: string,
    inferredYear: number,
  ): { date: Date; remainder: string } | null {
    const fullBr = line.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(.+)$/);
    if (fullBr) {
      const day = Number.parseInt(fullBr[1], 10);
      const month = Number.parseInt(fullBr[2], 10);
      const year = Number.parseInt(fullBr[3], 10);
      const date = this.buildUtcDate(year, month, day);
      return date ? { date, remainder: fullBr[4] } : null;
    }

    const shortBr = line.match(/^(\d{2})\/(\d{2})\s+(.+)$/);
    if (shortBr) {
      const day = Number.parseInt(shortBr[1], 10);
      const month = Number.parseInt(shortBr[2], 10);
      const date = this.buildUtcDate(inferredYear, month, day);
      return date ? { date, remainder: shortBr[3] } : null;
    }

    const monthText = line.match(/^(\d{2})\s+([A-ZÇ]{3})\s+(.+)$/i);
    if (monthText) {
      const day = Number.parseInt(monthText[1], 10);
      const month = MONTH_ABBR[monthText[2].toUpperCase()];
      if (month !== undefined) {
        const date = this.buildUtcDate(inferredYear, month, day);
        return date ? { date, remainder: monthText[3] } : null;
      }
    }

    return null;
  }

  private extractTrailingAmount(
    remainder: string,
  ): {
    description: string;
    amount: Prisma.Decimal;
    sign: 'POSITIVE' | 'NEGATIVE';
  } | null {
    const match = remainder.match(
      /^(.*?)\s+(-?\s*(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}|-?\s*(?:R\$\s*)?\d+\.\d{2})\s*([DC])?$/i,
    );
    if (!match) {
      return null;
    }

    const description = match[1].trim();
    const rawValue = match[2].replace(/R\$/gi, '').replace(/\s+/g, '');
    const dcFlag = match[3]?.toUpperCase();

    const normalized = rawValue.includes(',')
      ? rawValue.replace(/\./g, '').replace(',', '.')
      : rawValue;

    if (!/^-?\d+(\.\d{2})$/.test(normalized)) {
      return null;
    }

    const decimal = new Prisma.Decimal(normalized);
    if (decimal.isZero()) {
      return null;
    }

    const sign: 'POSITIVE' | 'NEGATIVE' =
      decimal.isNegative() || dcFlag === 'D' ? 'NEGATIVE' : 'POSITIVE';

    return {
      description,
      amount: decimal.abs().toDecimalPlaces(2),
      sign,
    };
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
}
