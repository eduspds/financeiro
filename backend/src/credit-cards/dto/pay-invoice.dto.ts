import { IsISO8601, IsUUID } from 'class-validator';

export class PayInvoiceDto {
  @IsUUID()
  fromAccountId: string;

  @IsISO8601({ strict: true })
  paidAt: string;
}
