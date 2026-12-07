import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { ImportBatchModel } from '../generated/prisma/models/ImportBatch';
import type { ImportItemModel } from '../generated/prisma/models/ImportItem';
import type { UserModel } from '../generated/prisma/models/User';
import { UpdateImportItemDto } from './dto/update-import-item.dto';
import { UploadImportDto } from './dto/upload-import.dto';
import { ImportsService } from './imports.service';
import type {
  ConfirmImportBatchResult,
  ImportBatchWithItems,
  UploadedImportFile,
} from './imports.service';

const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
    }),
  )
  async upload(
    @CurrentUser() user: UserModel,
    @UploadedFile() file: UploadedImportFile | undefined,
    @Body() uploadImportDto: UploadImportDto,
  ): Promise<ImportBatchWithItems> {
    return this.importsService.uploadBatch(user.id, file, uploadImportDto);
  }

  @Get(':batchId')
  async getBatch(
    @CurrentUser() user: UserModel,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ): Promise<ImportBatchWithItems> {
    return this.importsService.getBatch(user.id, batchId);
  }

  @Patch(':batchId/items/:itemId')
  async updateItem(
    @CurrentUser() user: UserModel,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() updateImportItemDto: UpdateImportItemDto,
  ): Promise<ImportItemModel> {
    return this.importsService.updateItem(
      user.id,
      batchId,
      itemId,
      updateImportItemDto,
    );
  }

  @Post(':batchId/confirm')
  async confirmBatch(
    @CurrentUser() user: UserModel,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ): Promise<ConfirmImportBatchResult> {
    return this.importsService.confirmBatch(user.id, batchId);
  }

  @Delete(':batchId')
  async cancelBatch(
    @CurrentUser() user: UserModel,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ): Promise<ImportBatchModel> {
    return this.importsService.cancelBatch(user.id, batchId);
  }
}
