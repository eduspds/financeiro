import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { ParsedImportEntry } from './parsed-import-entry.interface';

@Injectable()
export class OfxParser {
  parse(buffer: Buffer): ParsedImportEntry[] {
    const content = this.decodeBuffer(buffer);
    const blockRegex = /<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi;
    const entries: ParsedImportEntry[] = [];

    for (const match of content.matchAll(blockRegex)) {
      const block = match[1];
      const rawDate = this.extractTag(block, 'DTPOSTED');
      const rawAmount = this.extractTag(block, 'TRNAMT');
      const rawType = this.extractTag(block, 'TRNTYPE');
      const memo = this.extractTag(block, 'MEMO');
      const name = this.extractTag(block, 'NAME');

      if (!rawDate || !rawAmount) {
        continue;
      }

      const date = this.parseOfxDate(rawDate);
      const parsedAmount = this.parseAmount(rawAmount, rawType);
      const description = this.normalizeDescription(memo ?? name ?? '');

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

  private extractTag(block: string, tagName: string): string | null {
    const regex = new RegExp(
      `<${tagName}>\\s*([^<\\r\\n]+)`,
      'i',
    );
    const match = block.match(regex);
    return match ? match[1].trim() : null;
  }

  private parseOfxDate(raw: string): Date | null {
    const match = raw.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!match) {
      return null;
    }

    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }

    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  }

  private parseAmount(
    raw: string,
    rawType: string | null,
  ): { amount: Prisma.Decimal; sign: 'POSITIVE' | 'NEGATIVE' } | null {
    const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return null;
    }

    const decimal = new Prisma.Decimal(cleaned);
    if (decimal.isZero()) {
      return null;
    }

    const sign: 'POSITIVE' | 'NEGATIVE' = decimal.isNegative()
      ? 'NEGATIVE'
      : rawType?.toUpperCase() === 'DEBIT'
        ? 'NEGATIVE'
        : 'POSITIVE';

    return {
      amount: decimal.abs().toDecimalPlaces(2),
      sign,
    };
  }

  private normalizeDescription(raw: string): string {
    return raw.replace(/\s+/g, ' ').trim().slice(0, 150);
  }
}
