import { IsUUID } from 'class-validator';

export class ListTransfersQueryDto {
  @IsUUID()
  spaceId: string;
}
