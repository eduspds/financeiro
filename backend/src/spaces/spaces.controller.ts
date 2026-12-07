import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { SpaceModel } from '../generated/prisma/models/Space';
import type { SpaceInviteModel } from '../generated/prisma/models/SpaceInvite';
import type { SpaceMemberModel } from '../generated/prisma/models/SpaceMember';
import type { UserModel } from '../generated/prisma/models/User';
import { CreateSpaceInviteDto } from './dto/create-space-invite.dto';
import { CreateSpaceDto } from './dto/create-space.dto';
import { UpdateSpaceDto } from './dto/update-space.dto';
import { SpacesService } from './spaces.service';
import type {
  AcceptInviteResult,
  SpaceWithMembershipSummary,
} from './spaces.service';

@Controller('spaces')
export class SpacesController {
  constructor(private readonly spacesService: SpacesService) {}

  @Post()
  async create(
    @CurrentUser() user: UserModel,
    @Body() createSpaceDto: CreateSpaceDto,
  ): Promise<SpaceWithMembershipSummary> {
    return this.spacesService.create(user.id, createSpaceDto);
  }

  @Get()
  async findAll(
    @CurrentUser() user: UserModel,
  ): Promise<SpaceWithMembershipSummary[]> {
    return this.spacesService.findAllForUser(user.id);
  }

  @Post('invites/:code/accept')
  async acceptInvite(
    @CurrentUser() user: UserModel,
    @Param('code') code: string,
  ): Promise<AcceptInviteResult> {
    return this.spacesService.acceptInvite(user.id, code);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: UserModel,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateSpaceDto: UpdateSpaceDto,
  ): Promise<SpaceModel> {
    return this.spacesService.update(user.id, id, updateSpaceDto);
  }

  @Post(':spaceId/invites')
  async createInvite(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() createSpaceInviteDto: CreateSpaceInviteDto,
  ): Promise<SpaceInviteModel> {
    return this.spacesService.createInvite(
      user.id,
      spaceId,
      createSpaceInviteDto,
    );
  }

  @Get(':spaceId/invites')
  async listInvites(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
  ): Promise<SpaceInviteModel[]> {
    return this.spacesService.listInvites(user.id, spaceId);
  }

  @Delete(':spaceId/invites/:inviteId')
  async revokeInvite(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('inviteId', ParseUUIDPipe) inviteId: string,
  ): Promise<SpaceInviteModel> {
    return this.spacesService.revokeInvite(user.id, spaceId, inviteId);
  }

  @Delete(':spaceId/members/:memberUserId')
  async removeMember(
    @CurrentUser() user: UserModel,
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('memberUserId', ParseUUIDPipe) memberUserId: string,
  ): Promise<SpaceMemberModel> {
    return this.spacesService.removeMember(user.id, spaceId, memberUserId);
  }
}
