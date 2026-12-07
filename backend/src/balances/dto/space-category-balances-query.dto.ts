import { IsEnum, IsISO8601, IsOptional } from 'class-validator';
import { TransactionType } from '../../generated/prisma/enums';

export class SpaceCategoryBalancesQueryDto {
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
