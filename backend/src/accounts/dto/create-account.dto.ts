import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AccountType } from '../../generated/prisma/enums';

export class CreateAccountCreditCardDto {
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
      'creditLimit must be a positive decimal greater than 0 with up to 12 integer digits and up to 2 decimal places',
  })
  creditLimit: string;

  @IsInt()
  @Min(1)
  @Max(31)
  closingDay: number;

  @IsInt()
  @Min(1)
  @Max(31)
  dueDay: number;
}

export class CreateAccountDto {
  @IsUUID()
  spaceId: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  institution?: string;

  @IsEnum(AccountType)
  type: AccountType;

  @IsOptional()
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
  @Matches(/^-?\d{1,12}(\.\d{1,2})?$/, {
    message:
      'initialBalance must be a valid decimal with up to 12 integer digits and up to 2 decimal places',
  })
  initialBalance?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateAccountCreditCardDto)
  creditCard?: CreateAccountCreditCardDto;
}
