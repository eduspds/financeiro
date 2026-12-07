import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CreditCardModel } from '../generated/prisma/models/CreditCard';
import type { UserModel } from '../generated/prisma/models/User';
import { CreditCardsService } from './credit-cards.service';
import type {
  CreateCardPurchaseResult,
  CreditCardSummary,
  DeleteInstallmentGroupResult,
  InvoiceDetails,
  PayInvoiceResult,
} from './credit-cards.service';
import { CreateCardPurchaseDto } from './dto/create-card-purchase.dto';
import { CreateCreditCardDto } from './dto/create-credit-card.dto';
import { PayInvoiceDto } from './dto/pay-invoice.dto';

@Controller('credit-cards')
export class CreditCardsController {
  constructor(private readonly creditCardsService: CreditCardsService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createCreditCardDto: CreateCreditCardDto,
  ): Promise<CreditCardModel> {
    return this.creditCardsService.create(user.id, createCreditCardDto);
  }

  @Post(':accountId/purchases')
  async createPurchase(
    @CurrentUser() user: UserModel,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body() createCardPurchaseDto: CreateCardPurchaseDto,
  ): Promise<CreateCardPurchaseResult> {
    return this.creditCardsService.createPurchase(
      user.id,
      accountId,
      createCardPurchaseDto,
    );
  }

  @Get(':accountId')
  async getCardSummary(
    @CurrentUser() user: UserModel,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<CreditCardSummary> {
    return this.creditCardsService.getCardSummary(user.id, accountId);
  }

  @Get(':accountId/invoices/:invoiceId')
  async getInvoiceDetails(
    @CurrentUser() user: UserModel,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ): Promise<InvoiceDetails> {
    return this.creditCardsService.getInvoiceDetails(
      user.id,
      accountId,
      invoiceId,
    );
  }

  @Post(':accountId/invoices/:invoiceId/pay')
  async payInvoice(
    @CurrentUser() user: UserModel,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() payInvoiceDto: PayInvoiceDto,
  ): Promise<PayInvoiceResult> {
    return this.creditCardsService.payInvoice(
      user.id,
      accountId,
      invoiceId,
      payInvoiceDto,
    );
  }

  @Delete(':accountId/installment-groups/:installmentGroupId')
  async removeInstallmentGroup(
    @CurrentUser() user: UserModel,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Param('installmentGroupId', ParseUUIDPipe) installmentGroupId: string,
  ): Promise<DeleteInstallmentGroupResult> {
    return this.creditCardsService.removeInstallmentGroup(
      user.id,
      accountId,
      installmentGroupId,
    );
  }
}
