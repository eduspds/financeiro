import { IsUUID } from 'class-validator';

export class UploadImportDto {
  @IsUUID()
  spaceId: string;

  @IsUUID()
  accountId: string;
}
