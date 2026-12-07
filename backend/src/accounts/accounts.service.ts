import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import { AccountType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

export type AccountWithCreditCard = Prisma.AccountGetPayload<{
  include: { creditCard: true };
}>;

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createAccountDto: CreateAccountDto,
  ): Promise<AccountWithCreditCard> {
    if (
      createAccountDto.creditCard !== undefined &&
      createAccountDto.type !== AccountType.CREDIT_CARD
    ) {
      throw new BadRequestException(
        'creditCard configuration is only allowed when account type is CREDIT_CARD',
      );
    }

    await this.spaceAccess.assertEditor(createAccountDto.spaceId, userId);

    return this.prisma.account.create({
      data: {
        spaceId: createAccountDto.spaceId,
        name: createAccountDto.name,
        institution: createAccountDto.institution ?? null,
        type: createAccountDto.type,
        initialBalance: new Prisma.Decimal(
          createAccountDto.initialBalance ?? '0',
        ),
        isActive: true,
        ...(createAccountDto.creditCard !== undefined
          ? {
              creditCard: {
                create: {
                  creditLimit: new Prisma.Decimal(
                    createAccountDto.creditCard.creditLimit,
                  ),
                  closingDay: createAccountDto.creditCard.closingDay,
                  dueDay: createAccountDto.creditCard.dueDay,
                },
              },
            }
          : {}),
      },
      include: {
        creditCard: true,
      },
    });
  }

  async findAllBySpace(
    userId: string,
    spaceId: string,
  ): Promise<AccountWithCreditCard[]> {
    await this.spaceAccess.assertViewer(spaceId, userId);

    return this.prisma.account.findMany({
      where: {
        spaceId,
      },
      include: {
        creditCard: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async update(
    userId: string,
    id: string,
    updateAccountDto: UpdateAccountDto,
  ): Promise<AccountWithCreditCard> {
    const existing = await this.prisma.account.findUnique({
      where: { id },
      include: { creditCard: true },
    });

    if (!existing) {
      throw new NotFoundException(`Account with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    if (
      updateAccountDto.creditCard !== undefined &&
      (existing.type !== AccountType.CREDIT_CARD ||
        existing.creditCard === null)
    ) {
      throw new BadRequestException(
        'creditCard update is only allowed for configured CREDIT_CARD accounts',
      );
    }

    return this.prisma.account.update({
      where: { id },
      data: {
        ...(updateAccountDto.name !== undefined
          ? { name: updateAccountDto.name }
          : {}),
        ...(updateAccountDto.institution !== undefined
          ? { institution: updateAccountDto.institution }
          : {}),
        ...(updateAccountDto.isActive !== undefined
          ? { isActive: updateAccountDto.isActive }
          : {}),
        ...(updateAccountDto.creditCard !== undefined
          ? {
              creditCard: {
                update: {
                  ...(updateAccountDto.creditCard.creditLimit !== undefined
                    ? {
                        creditLimit: new Prisma.Decimal(
                          updateAccountDto.creditCard.creditLimit,
                        ),
                      }
                    : {}),
                  ...(updateAccountDto.creditCard.closingDay !== undefined
                    ? { closingDay: updateAccountDto.creditCard.closingDay }
                    : {}),
                  ...(updateAccountDto.creditCard.dueDay !== undefined
                    ? { dueDay: updateAccountDto.creditCard.dueDay }
                    : {}),
                },
              },
            }
          : {}),
      },
      include: {
        creditCard: true,
      },
    });
  }
}
