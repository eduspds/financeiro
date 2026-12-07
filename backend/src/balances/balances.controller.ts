import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { UserModel } from '../generated/prisma/models/User';
import { BalancesService } from './balances.service';
import type {
  AccountBalanceItem,
  CategoryBalanceItem,
  SpaceBalanceSummary,
} from './balances.service';
import { ListAccountBalancesQueryDto } from './dto/list-account-balances-query.dto';
import { SpaceCategoryBalancesQueryDto } from './dto/space-category-balances-query.dto';
import { SpaceSummaryQueryDto } from './dto/space-summary-query.dto';

@Controller('balances')
export class BalancesController {
  constructor(private readonly balancesService: BalancesService) {}

  @Get('accounts')
  async getAccountBalances(
    @CurrentUser() user: UserModel,
    @Query() query: ListAccountBalancesQueryDto,
  ): Promise<AccountBalanceItem[]> {
    return this.balancesService.getAccountBalancesBySpace(
      user.id,
      query.spaceId,
    );
  }

  @Get('spaces/:spaceId')
  async getSpaceSummary(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Query() query: SpaceSummaryQueryDto,
  ): Promise<SpaceBalanceSummary> {
    return this.balancesService.getSpaceSummary(user.id, spaceId, query);
  }

  @Get('spaces/:spaceId/categories')
  async getCategoryBalances(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Query() query: SpaceCategoryBalancesQueryDto,
  ): Promise<CategoryBalanceItem[]> {
    return this.balancesService.getCategoryBalancesBySpace(
      user.id,
      spaceId,
      query,
    );
  }
}
