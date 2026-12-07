import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SpaceAccessService } from '../auth/space-access.service';
import { Prisma } from '../generated/prisma/client';
import type { TransferModel } from '../generated/prisma/models/Transfer';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { UpdateTransferDto } from './dto/update-transfer.dto';

@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly spaceAccess: SpaceAccessService,
  ) {}

  async create(
    userId: string,
    createTransferDto: CreateTransferDto,
  ): Promise<TransferModel> {
    if (createTransferDto.fromAccountId === createTransferDto.toAccountId) {
      throw new BadRequestException(
        'Source and destination accounts must be different',
      );
    }

    await this.spaceAccess.assertAccountWriteAccess(
      createTransferDto.fromAccountId,
      userId,
    );
    await this.spaceAccess.assertAccountReadAccess(
      createTransferDto.toAccountId,
      userId,
    );

    return this.prisma.transfer.create({
      data: {
        fromAccountId: createTransferDto.fromAccountId,
        toAccountId: createTransferDto.toAccountId,
        amount: new Prisma.Decimal(createTransferDto.amount),
        description: createTransferDto.description ?? null,
        date: new Date(createTransferDto.date),
      },
    });
  }

  async findAllBySpace(
    userId: string,
    spaceId: string,
  ): Promise<TransferModel[]> {
    await this.spaceAccess.assertViewer(spaceId, userId);

    return this.prisma.transfer.findMany({
      where: {
        OR: [{ fromAccount: { spaceId } }, { toAccount: { spaceId } }],
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async update(
    userId: string,
    id: string,
    updateTransferDto: UpdateTransferDto,
  ): Promise<TransferModel> {
    const existing = await this.prisma.transfer.findUnique({
      where: { id },
      include: {
        creditCardInvoice: {
          select: { id: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Transfer with id "${id}" not found`);
    }

    await this.spaceAccess.assertAccountWriteAccess(
      existing.fromAccountId,
      userId,
    );
    await this.spaceAccess.assertAccountReadAccess(
      existing.toAccountId,
      userId,
    );

    if (existing.creditCardInvoice !== null) {
      throw new BadRequestException(
        'Cannot edit a transfer linked to a credit card invoice payment',
      );
    }

    const nextFromAccountId =
      updateTransferDto.fromAccountId ?? existing.fromAccountId;
    const nextToAccountId =
      updateTransferDto.toAccountId ?? existing.toAccountId;

    if (nextFromAccountId === nextToAccountId) {
      throw new BadRequestException(
        'Source and destination accounts must be different',
      );
    }

    if (
      updateTransferDto.fromAccountId !== undefined &&
      updateTransferDto.fromAccountId !== existing.fromAccountId
    ) {
      await this.spaceAccess.assertAccountWriteAccess(
        updateTransferDto.fromAccountId,
        userId,
      );
    }

    if (
      updateTransferDto.toAccountId !== undefined &&
      updateTransferDto.toAccountId !== existing.toAccountId
    ) {
      await this.spaceAccess.assertAccountReadAccess(
        updateTransferDto.toAccountId,
        userId,
      );
    }

    return this.prisma.transfer.update({
      where: { id },
      data: {
        ...(updateTransferDto.fromAccountId !== undefined
          ? { fromAccountId: updateTransferDto.fromAccountId }
          : {}),
        ...(updateTransferDto.toAccountId !== undefined
          ? { toAccountId: updateTransferDto.toAccountId }
          : {}),
        ...(updateTransferDto.amount !== undefined
          ? { amount: new Prisma.Decimal(updateTransferDto.amount) }
          : {}),
        ...(updateTransferDto.description !== undefined
          ? { description: updateTransferDto.description }
          : {}),
        ...(updateTransferDto.date !== undefined
          ? { date: new Date(updateTransferDto.date) }
          : {}),
      },
    });
  }

  async remove(userId: string, id: string): Promise<TransferModel> {
    const existing = await this.prisma.transfer.findUnique({
      where: { id },
      include: {
        creditCardInvoice: {
          select: { id: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Transfer with id "${id}" not found`);
    }

    await this.spaceAccess.assertAccountWriteAccess(
      existing.fromAccountId,
      userId,
    );
    await this.spaceAccess.assertAccountReadAccess(
      existing.toAccountId,
      userId,
    );

    if (existing.creditCardInvoice !== null) {
      throw new BadRequestException(
        'Cannot delete a transfer linked to a credit card invoice payment',
      );
    }

    return this.prisma.transfer.delete({
      where: { id },
    });
  }
}
