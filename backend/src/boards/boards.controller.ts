import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Actor } from '../access/actor.js';
import { CurrentActor } from '../access/current-actor.decorator.js';
import { BoardDto, BoardViewDto, ProjectStatusDto } from '../common/models.dto.js';
import { CreateBoardDto, ReorderStatusesDto, StatusNameDto, UpdateBoardDto } from './boards.dto.js';
import { BoardsService } from './boards.service.js';

@ApiTags('statuses')
@Controller()
export class StatusesController {
  constructor(private readonly boards: BoardsService) {}

  @Get('projects/:projectId/statuses')
  @ApiOperation({ operationId: 'listStatuses', summary: 'Статусы проекта' })
  @ApiOkResponse({ type: [ProjectStatusDto] })
  list(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.boards.listStatuses(actor, projectId);
  }

  @Post('projects/:projectId/statuses')
  @ApiOperation({ operationId: 'createStatus', summary: 'Добавить статус перед «Выполнена»' })
  @ApiCreatedResponse({ type: ProjectStatusDto })
  create(@CurrentActor() actor: Actor, @Param('projectId') projectId: string, @Body() dto: StatusNameDto) {
    return this.boards.createStatus(actor, projectId, dto.name);
  }

  @Put('projects/:projectId/statuses/order')
  @ApiOperation({ operationId: 'reorderStatuses', summary: 'Переставить статусы проекта' })
  @ApiOkResponse({ type: [ProjectStatusDto] })
  reorder(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Body() dto: ReorderStatusesDto,
  ) {
    return this.boards.reorderStatuses(actor, projectId, dto.statusIds);
  }

  @Patch('statuses/:statusId')
  @ApiOperation({ operationId: 'renameStatus', summary: 'Переименовать статус' })
  @ApiOkResponse({ type: ProjectStatusDto })
  rename(@CurrentActor() actor: Actor, @Param('statusId') statusId: string, @Body() dto: StatusNameDto) {
    return this.boards.renameStatus(actor, statusId, dto.name);
  }

  @Delete('statuses/:statusId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteStatus', summary: 'Удалить статус без задач' })
  @ApiNoContentResponse()
  async remove(@CurrentActor() actor: Actor, @Param('statusId') statusId: string) {
    await this.boards.deleteStatus(actor, statusId);
  }
}

@ApiTags('boards')
@Controller()
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get('projects/:projectId/boards')
  @ApiOperation({ operationId: 'listBoards', summary: 'Доски проекта' })
  @ApiOkResponse({ type: [BoardDto] })
  list(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.boards.listBoards(actor, projectId);
  }

  @Post('projects/:projectId/boards')
  @ApiOperation({ operationId: 'createBoard', summary: 'Создать доску с фильтром задач' })
  @ApiCreatedResponse({ type: BoardDto })
  create(@CurrentActor() actor: Actor, @Param('projectId') projectId: string, @Body() dto: CreateBoardDto) {
    return this.boards.createBoard(actor, projectId, dto);
  }

  @Get('boards/:boardId')
  @ApiOperation({ operationId: 'getBoard', summary: 'Доска: статусы и задачи по фильтру' })
  @ApiOkResponse({ type: BoardViewDto })
  get(@CurrentActor() actor: Actor, @Param('boardId') boardId: string) {
    return this.boards.getBoard(actor, boardId);
  }

  @Patch('boards/:boardId')
  @ApiOperation({ operationId: 'updateBoard', summary: 'Переименовать доску или сменить фильтр' })
  @ApiOkResponse({ type: BoardDto })
  update(@CurrentActor() actor: Actor, @Param('boardId') boardId: string, @Body() dto: UpdateBoardDto) {
    return this.boards.updateBoard(actor, boardId, dto);
  }

  @Delete('boards/:boardId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteBoard', summary: 'Удалить доску (задачи сохраняются)' })
  @ApiNoContentResponse()
  async remove(@CurrentActor() actor: Actor, @Param('boardId') boardId: string) {
    await this.boards.deleteBoard(actor, boardId);
  }
}
