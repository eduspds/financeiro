import { IsUUID } from 'class-validator';

export class ListAccountBalancesQueryDto {
  @IsUUID()
  spaceId: string;
}
