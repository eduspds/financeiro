import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { SpaceRole } from '../../generated/prisma/enums';

export class CreateSpaceInviteDto {
  @IsOptional()
  @IsIn([SpaceRole.MEMBER, SpaceRole.VIEWER])
  role?: typeof SpaceRole.MEMBER | typeof SpaceRole.VIEWER;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  expiresInDays?: number;
}
