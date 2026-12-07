import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { ScheduleOccurrenceStatus } from '../../generated/prisma/enums';

export class UpsertScheduleOccurrenceDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  referenceYear: number;

  @IsInt()
  @Min(1)
  @Max(12)
  referenceMonth: number;

  @IsEnum(ScheduleOccurrenceStatus)
  status: ScheduleOccurrenceStatus;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null)
  @IsISO8601({ strict: true })
  paidAt?: string | null;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null)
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
      'paidAmount must be a positive decimal greater than 0 with up to 12 integer digits and up to 2 decimal places',
  })
  paidAmount?: string | null;
}
