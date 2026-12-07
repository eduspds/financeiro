import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { TransactionType } from '../../generated/prisma/enums';

export class CreateTransactionDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsEnum(TransactionType)
  type: TransactionType;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  description: string;

  @Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'string') {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value.toString();
    }
    return value;
  })
  @IsString()
  @Matches(/^(?!0+(?:\.0+)?$)\d{1,12}(?:\.\d{1,2})?$/, {
    message:
      'amount must be a positive decimal greater than 0 with up to 12 integer digits and up to 2 decimal places',
  })
  amount: string;

  @IsISO8601({ strict: true })
  date: string;
}
