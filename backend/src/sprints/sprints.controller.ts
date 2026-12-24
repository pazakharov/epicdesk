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
import { SprintDto } from '../common/models.dto.js';
import { CreateSprintDto, UpdateSprintDto } from './sprints.dto.js';
import { SprintsService } from './sprints.service.js';

@ApiTags('sprints')
@Controller()
export class SprintsController {
  constructor(private readonly sprints: SprintsService) {}

  @Get('projects/:projectId/sprints')
  @ApiOperation({ operationId: 'listSprints', summary: 'Спринты проекта' })
  @ApiOkResponse({ type: [SprintDto] })
  list(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.sprints.list(actor, projectId);
  }

  @Post('projects/:projectId/sprints')
  @ApiOperation({ operationId: 'createSprint', summary: 'Создать спринт' })
  @ApiCreatedResponse({ type: SprintDto })
  create(@CurrentActor() actor: Actor, @Param('projectId') projectId: string, @Body() dto: CreateSprintDto) {
    return this.sprints.create(actor, projectId, dto);
  }

  @Patch('sprints/:sprintId')
  @ApiOperation({ operationId: 'updateSprint', summary: 'Изменить запланированный или активный спринт' })
  @ApiOkResponse({ type: SprintDto })
  update(@CurrentActor() actor: Actor, @Param('sprintId') sprintId: string, @Body() dto: UpdateSprintDto) {
    return this.sprints.update(actor, sprintId, dto);
  }

  @Delete('sprints/:sprintId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteSprint', summary: 'Удалить пустой запланированный спринт' })
  @ApiNoContentResponse()
  async remove(@CurrentActor() actor: Actor, @Param('sprintId') sprintId: string) {
    await this.sprints.remove(actor, sprintId);
  }

  @Post('sprints/:sprintId/activate')
  @HttpCode(200)
  @ApiOperation({ operationId: 'activateSprint', summary: 'Сделать спринт активным' })
  @ApiOkResponse({ type: SprintDto })
  activate(@CurrentActor() actor: Actor, @Param('sprintId') sprintId: string) {
    return this.sprints.activate(actor, sprintId);
  }

  @Post('sprints/:sprintId/complete')
  @HttpCode(200)
  @ApiOperation({ operationId: 'completeSprint', summary: 'Завершить активный спринт' })
  @ApiOkResponse({ type: SprintDto })
  complete(@CurrentActor() actor: Actor, @Param('sprintId') sprintId: string) {
    return this.sprints.complete(actor, sprintId);
  }

  @Put('sprints/:sprintId/stories/:storyId')
  @ApiOperation({ operationId: 'addStoryToSprint', summary: 'Добавить или перенести историю в спринт' })
  @ApiOkResponse({ type: SprintDto })
  addStory(
    @CurrentActor() actor: Actor,
    @Param('sprintId') sprintId: string,
    @Param('storyId') storyId: string,
  ) {
    return this.sprints.addStory(actor, sprintId, storyId);
  }

  @Delete('sprints/:sprintId/stories/:storyId')
  @ApiOperation({ operationId: 'removeStoryFromSprint', summary: 'Убрать историю из запланированного или активного спринта' })
  @ApiOkResponse({ type: SprintDto })
  removeStory(
    @CurrentActor() actor: Actor,
    @Param('sprintId') sprintId: string,
    @Param('storyId') storyId: string,
  ) {
    return this.sprints.removeStory(actor, sprintId, storyId);
  }
}
