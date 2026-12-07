import { Transform } from 'class-transformer';
import { IsInt, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export class CreateCreditCardDto {
  @IsUUID()
  accountId: string;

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
