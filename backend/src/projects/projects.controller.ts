import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Actor } from '../access/actor.js';
import { CurrentActor } from '../access/current-actor.decorator.js';
import {
  AssignableAgentDto,
  IncomingInvitationDto,
  InvitationDto,
  MembersResponseDto,
  MessageDto,
  ProjectDto,
} from '../common/models.dto.js';
import {
  CreateProjectDto,
  InviteMemberDto,
  TransferOwnershipDto,
  UpdateProjectDto,
} from './projects.dto.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('projects')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @ApiOperation({ operationId: 'listProjects', summary: 'Доступные проекты' })
  @ApiOkResponse({ type: [ProjectDto] })
  list(@CurrentActor() actor: Actor) {
    return this.projects.list(actor);
  }

  @Post()
  @ApiOperation({ operationId: 'createProject', summary: 'Создать проект' })
  @ApiCreatedResponse({ type: ProjectDto })
  create(@CurrentActor() actor: Actor, @Body() dto: CreateProjectDto) {
    return this.projects.create(actor, dto);
  }

  @Get(':projectId')
  @ApiOperation({ operationId: 'getProject', summary: 'Проект по идентификатору' })
  @ApiOkResponse({ type: ProjectDto })
  get(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.projects.get(actor, projectId);
  }

  @Patch(':projectId')
  @ApiOperation({ operationId: 'updateProject', summary: 'Переименовать проект или изменить описание' })
  @ApiOkResponse({ type: ProjectDto })
  update(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(actor, projectId, dto);
  }

  @Post(':projectId/close')
  @HttpCode(200)
  @ApiOperation({ operationId: 'closeProject', summary: 'Закрыть проект' })
  @ApiOkResponse({ type: ProjectDto })
  close(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.projects.close(actor, projectId);
  }

  @Post(':projectId/reopen')
  @HttpCode(200)
  @ApiOperation({ operationId: 'reopenProject', summary: 'Открыть закрытый проект' })
  @ApiOkResponse({ type: ProjectDto })
  reopen(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.projects.reopen(actor, projectId);
  }

  @Delete(':projectId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteProject', summary: 'Удалить закрытый проект' })
  @ApiNoContentResponse()
  async remove(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    await this.projects.remove(actor, projectId);
  }

  @Get(':projectId/members')
  @ApiOperation({ operationId: 'listProjectMembers', summary: 'Участники и ожидающие приглашения' })
  @ApiOkResponse({ type: MembersResponseDto })
  members(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.projects.members(actor, projectId);
  }

  @Post(':projectId/invitations')
  @ApiOperation({ operationId: 'inviteMember', summary: 'Пригласить пользователя по почте' })
  @ApiCreatedResponse({ type: InvitationDto })
  invite(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.projects.invite(actor, projectId, dto.email);
  }

  @Delete(':projectId/members/:userId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeMember', summary: 'Исключить участника проекта' })
  @ApiNoContentResponse()
  async removeMember(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Param('userId') userId: string,
  ) {
    await this.projects.removeMember(actor, projectId, userId);
  }

  @Post(':projectId/leave')
  @HttpCode(204)
  @ApiOperation({ operationId: 'leaveProject', summary: 'Выйти из проекта' })
  @ApiNoContentResponse()
  async leave(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    await this.projects.leave(actor, projectId);
  }

  @Post(':projectId/transfer-ownership')
  @HttpCode(200)
  @ApiOperation({ operationId: 'transferOwnership', summary: 'Передать владение участнику' })
  @ApiOkResponse({ type: ProjectDto })
  transfer(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    return this.projects.transferOwnership(actor, projectId, dto.userId);
  }

  @Get(':projectId/assignable-agents')
  @ApiOperation({ operationId: 'listAssignableAgents', summary: 'Агенты с действующим токеном на проект' })
  @ApiOkResponse({ type: [AssignableAgentDto] })
  assignableAgents(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.projects.assignableAgents(actor, projectId);
  }
}

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get('incoming')
  @ApiOperation({ operationId: 'listIncomingInvitations', summary: 'Входящие приглашения пользователя' })
  @ApiOkResponse({ type: [IncomingInvitationDto] })
  incoming(@CurrentActor() actor: Actor) {
    return this.projects.incomingInvitations(actor);
  }

  @Post(':invitationId/accept')
  @HttpCode(200)
  @ApiOperation({ operationId: 'acceptInvitation', summary: 'Принять приглашение' })
  @ApiOkResponse({ type: MessageDto })
  accept(@CurrentActor() actor: Actor, @Param('invitationId') invitationId: string) {
    return this.projects.respondInvitation(actor, invitationId, 'accept');
  }

  @Post(':invitationId/decline')
  @HttpCode(200)
  @ApiOperation({ operationId: 'declineInvitation', summary: 'Отклонить приглашение' })
  @ApiOkResponse({ type: MessageDto })
  decline(@CurrentActor() actor: Actor, @Param('invitationId') invitationId: string) {
    return this.projects.respondInvitation(actor, invitationId, 'decline');
  }
}
