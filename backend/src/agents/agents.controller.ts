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
import { AgentDto, AgentTokenDto, IssuedAgentTokenDto } from '../common/models.dto.js';
import { AgentNameDto, IssueAgentTokenDto } from './agents.dto.js';
import { AgentsService } from './agents.service.js';

@ApiTags('agents')
@Controller('agents')
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  @ApiOperation({ operationId: 'listAgents', summary: 'Справочник агентов пользователя' })
  @ApiOkResponse({ type: [AgentDto] })
  list(@CurrentActor() actor: Actor) {
    return this.agents.listAgents(actor);
  }

  @Post()
  @ApiOperation({ operationId: 'createAgent', summary: 'Создать агента' })
  @ApiCreatedResponse({ type: AgentDto })
  create(@CurrentActor() actor: Actor, @Body() dto: AgentNameDto) {
    return this.agents.createAgent(actor, dto.name);
  }

  @Patch(':agentId')
  @ApiOperation({ operationId: 'renameAgent', summary: 'Переименовать агента' })
  @ApiOkResponse({ type: AgentDto })
  rename(@CurrentActor() actor: Actor, @Param('agentId') agentId: string, @Body() dto: AgentNameDto) {
    return this.agents.renameAgent(actor, agentId, dto.name);
  }

  @Delete(':agentId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteAgent', summary: 'Удалить агента без задач и действующих токенов' })
  @ApiNoContentResponse()
  async remove(@CurrentActor() actor: Actor, @Param('agentId') agentId: string) {
    await this.agents.deleteAgent(actor, agentId);
  }
}

@ApiTags('agent-tokens')
@Controller('agent-tokens')
export class AgentTokensController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  @ApiOperation({ operationId: 'listAgentTokens', summary: 'Токены агентов пользователя' })
  @ApiOkResponse({ type: [AgentTokenDto] })
  list(@CurrentActor() actor: Actor) {
    return this.agents.listTokens(actor);
  }

  @Post()
  @ApiOperation({ operationId: 'issueAgentToken', summary: 'Выпустить токен агента (значение показывается один раз)' })
  @ApiCreatedResponse({ type: IssuedAgentTokenDto })
  issue(@CurrentActor() actor: Actor, @Body() dto: IssueAgentTokenDto) {
    return this.agents.issueToken(actor, dto);
  }

  @Post(':tokenId/revoke')
  @HttpCode(200)
  @ApiOperation({ operationId: 'revokeAgentToken', summary: 'Отозвать токен агента' })
  @ApiOkResponse({ type: AgentTokenDto })
  revoke(@CurrentActor() actor: Actor, @Param('tokenId') tokenId: string) {
    return this.agents.revokeToken(actor, tokenId);
  }
}
