import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import type { PaymentManualModel } from '../generated/prisma/models/PaymentManual';
import { PrismaService } from '../prisma/prisma.service';
import { CreateManualDto } from './dto/create-manual.dto';
import { UpdateManualDto } from './dto/update-manual.dto';

@Injectable()
export class ManualsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createManualDto: CreateManualDto,
  ): Promise<PaymentManualModel> {
    await this.spaceAccess.assertEditor(createManualDto.spaceId, userId);

    if (createManualDto.accountId !== undefined) {
      await this.ensureAccountInSpace(
        createManualDto.accountId,
        createManualDto.spaceId,
      );
    }

    return this.prisma.paymentManual.create({
      data: {
        spaceId: createManualDto.spaceId,
        accountId: createManualDto.accountId ?? null,
        title: createManualDto.title,
        accessUrl: createManualDto.accessUrl ?? null,
        instructions: createManualDto.instructions,
      },
    });
  }

  async findAllBySpace(
    userId: string,
    spaceId: string,
  ): Promise<PaymentManualModel[]> {
    await this.spaceAccess.assertViewer(spaceId, userId);

    return this.prisma.paymentManual.findMany({
      where: { spaceId },
      orderBy: [{ title: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findOne(userId: string, id: string): Promise<PaymentManualModel> {
    const manual = await this.prisma.paymentManual.findUnique({
      where: { id },
    });

    if (!manual) {
      throw new NotFoundException(`Payment manual with id "${id}" not found`);
    }

    await this.spaceAccess.assertViewer(manual.spaceId, userId);
    return manual;
  }

  async update(
    userId: string,
    id: string,
    updateManualDto: UpdateManualDto,
  ): Promise<PaymentManualModel> {
    const existing = await this.prisma.paymentManual.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Payment manual with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    if (
      updateManualDto.accountId !== undefined &&
      updateManualDto.accountId !== null
    ) {
      await this.ensureAccountInSpace(
        updateManualDto.accountId,
        existing.spaceId,
      );
    }

    return this.prisma.paymentManual.update({
      where: { id },
      data: {
        ...(updateManualDto.accountId !== undefined
          ? { accountId: updateManualDto.accountId }
          : {}),
        ...(updateManualDto.title !== undefined
          ? { title: updateManualDto.title }
          : {}),
        ...(updateManualDto.accessUrl !== undefined
          ? { accessUrl: updateManualDto.accessUrl }
          : {}),
        ...(updateManualDto.instructions !== undefined
          ? { instructions: updateManualDto.instructions }
          : {}),
      },
    });
  }

  async remove(userId: string, id: string): Promise<PaymentManualModel> {
    const existing = await this.prisma.paymentManual.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Payment manual with id "${id}" not found`);
    }

    await this.spaceAccess.assertEditor(existing.spaceId, userId);

    return this.prisma.paymentManual.delete({
      where: { id },
    });
  }

  private async ensureAccountInSpace(
    accountId: string,
    spaceId: string,
  ): Promise<void> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: { id: true, spaceId: true },
    });

    if (!account) {
      throw new NotFoundException(`Account with id "${accountId}" not found`);
    }

    if (account.spaceId !== spaceId) {
      throw new BadRequestException(
        'Account must belong to the same space as the manual',
      );
    }
  }
}
