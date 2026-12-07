import { IsEnum, IsISO8601, IsOptional, IsUUID } from 'class-validator';
import { TransactionType } from '../../generated/prisma/enums';

export class ListTransactionsQueryDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;
}
