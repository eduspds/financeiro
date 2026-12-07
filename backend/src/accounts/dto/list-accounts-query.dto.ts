import { IsUUID } from 'class-validator';

export class ListAccountsQueryDto {
  @IsUUID()
  spaceId: string;
}
