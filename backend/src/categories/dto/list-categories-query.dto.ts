import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { TransactionType } from '../../generated/prisma/enums';

export class ListCategoriesQueryDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;
}
