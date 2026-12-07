import { IsUUID } from 'class-validator';

export class ListManualsQueryDto {
  @IsUUID()
  spaceId: string;
}
