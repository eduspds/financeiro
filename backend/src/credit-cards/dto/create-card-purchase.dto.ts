import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCardPurchaseDto {
  @IsUUID()
  spaceId: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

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
      'installmentAmount must be a positive decimal greater than 0 with up to 12 integer digits and up to 2 decimal places',
  })
  installmentAmount: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(48)
  totalInstallments?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(48)
  startingInstallment?: number;

  @IsISO8601({ strict: true })
  purchaseDate: string;
}
