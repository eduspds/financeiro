import { Prisma } from '../../generated/prisma/client';

export interface ParsedImportEntry {
  date: Date;
  description: string;
  amount: Prisma.Decimal;
  sign: 'POSITIVE' | 'NEGATIVE';
}
