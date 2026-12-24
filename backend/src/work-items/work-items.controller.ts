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
import {
  EpicDto,
  ProjectTreeDto,
  StoryDependencyDto,
  StoryDto,
  TaskCardDto,
  TaskDependencyDto,
} from '../common/models.dto.js';
import {
  CreateEpicDto,
  CreateStoryDependencyDto,
  CreateStoryDto,
  CreateTaskDependencyDto,
  CreateTaskDto,
  SetTaskAssigneeDto,
  TakeTaskDto,
  UpdateEpicDto,
  UpdateStoryDto,
  UpdateTaskDto,
} from './work-items.dto.js';
import { WorkItemsService } from './work-items.service.js';

@ApiTags('work-items')
@Controller()
export class WorkItemsController {
  constructor(private readonly workItems: WorkItemsService) {}

  @Get('projects/:projectId/tree')
  @ApiOperation({ operationId: 'getProjectTree', summary: 'Дерево эпиков, историй и задач проекта' })
  @ApiOkResponse({ type: ProjectTreeDto })
  tree(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.workItems.tree(actor, projectId);
  }

  @Post('projects/:projectId/epics')
  @ApiOperation({ operationId: 'createEpic', summary: 'Создать эпик' })
  @ApiCreatedResponse({ type: EpicDto })
  createEpic(
    @CurrentActor() actor: Actor,
    @Param('projectId') projectId: string,
    @Body() dto: CreateEpicDto,
  ) {
    return this.workItems.createEpic(actor, projectId, dto);
  }

  @Patch('epics/:epicId')
  @ApiOperation({ operationId: 'updateEpic', summary: 'Изменить эпик' })
  @ApiOkResponse({ type: EpicDto })
  updateEpic(@CurrentActor() actor: Actor, @Param('epicId') epicId: string, @Body() dto: UpdateEpicDto) {
    return this.workItems.updateEpic(actor, epicId, dto);
  }

  @Delete('epics/:epicId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteEpic', summary: 'Удалить пустой эпик' })
  @ApiNoContentResponse()
  async deleteEpic(@CurrentActor() actor: Actor, @Param('epicId') epicId: string) {
    await this.workItems.deleteEpic(actor, epicId);
  }

  @Post('epics/:epicId/stories')
  @ApiOperation({ operationId: 'createStory', summary: 'Создать историю в эпике' })
  @ApiCreatedResponse({ type: StoryDto })
  createStory(@CurrentActor() actor: Actor, @Param('epicId') epicId: string, @Body() dto: CreateStoryDto) {
    return this.workItems.createStory(actor, epicId, dto);
  }

  @Patch('stories/:storyId')
  @ApiOperation({ operationId: 'updateStory', summary: 'Изменить историю' })
  @ApiOkResponse({ type: StoryDto })
  updateStory(@CurrentActor() actor: Actor, @Param('storyId') storyId: string, @Body() dto: UpdateStoryDto) {
    return this.workItems.updateStory(actor, storyId, dto);
  }

  @Delete('stories/:storyId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteStory', summary: 'Удалить историю вместе с задачами' })
  @ApiNoContentResponse()
  async deleteStory(@CurrentActor() actor: Actor, @Param('storyId') storyId: string) {
    await this.workItems.deleteStory(actor, storyId);
  }

  @Post('stories/:storyId/dependencies')
  @ApiOperation({ operationId: 'addStoryDependency', summary: 'Добавить зависимость истории' })
  @ApiCreatedResponse({ type: StoryDependencyDto })
  addStoryDependency(
    @CurrentActor() actor: Actor,
    @Param('storyId') storyId: string,
    @Body() dto: CreateStoryDependencyDto,
  ) {
    return this.workItems.addStoryDependency(actor, storyId, dto.predecessorStoryId);
  }

  @Delete('stories/:storyId/dependencies/:predecessorStoryId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeStoryDependency', summary: 'Удалить зависимость истории' })
  @ApiNoContentResponse()
  async removeStoryDependency(
    @CurrentActor() actor: Actor,
    @Param('storyId') storyId: string,
    @Param('predecessorStoryId') predecessorStoryId: string,
  ) {
    await this.workItems.removeStoryDependency(actor, storyId, predecessorStoryId);
  }

  @Post('stories/:storyId/tasks')
  @ApiOperation({ operationId: 'createTask', summary: 'Создать задачу в истории' })
  @ApiCreatedResponse({ type: TaskCardDto })
  createTask(@CurrentActor() actor: Actor, @Param('storyId') storyId: string, @Body() dto: CreateTaskDto) {
    return this.workItems.createTask(actor, storyId, dto);
  }

  @Get('tasks/:taskId')
  @ApiOperation({ operationId: 'getTask', summary: 'Карточка задачи' })
  @ApiOkResponse({ type: TaskCardDto })
  getTask(@CurrentActor() actor: Actor, @Param('taskId') taskId: string) {
    return this.workItems.getTask(actor, taskId);
  }

  @Patch('tasks/:taskId')
  @ApiOperation({ operationId: 'updateTask', summary: 'Изменить задачу, статус или исполнителя' })
  @ApiOkResponse({ type: TaskCardDto })
  updateTask(@CurrentActor() actor: Actor, @Param('taskId') taskId: string, @Body() dto: UpdateTaskDto) {
    return this.workItems.updateTask(actor, taskId, dto);
  }

  @Put('tasks/:taskId/assignee')
  @ApiOperation({ operationId: 'setTaskAssignee', summary: 'Назначить или снять исполнителя задачи' })
  @ApiOkResponse({ type: TaskCardDto })
  setAssignee(
    @CurrentActor() actor: Actor,
    @Param('taskId') taskId: string,
    @Body() dto: SetTaskAssigneeDto,
  ) {
    return this.workItems.updateTask(actor, taskId, {
      assigneeUserId: dto.assigneeUserId,
      assigneeAgentId: dto.assigneeAgentId,
    });
  }

  @Delete('tasks/:taskId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteTask', summary: 'Удалить задачу' })
  @ApiNoContentResponse()
  async deleteTask(@CurrentActor() actor: Actor, @Param('taskId') taskId: string) {
    await this.workItems.deleteTask(actor, taskId);
  }

  @Post('tasks/:taskId/take')
  @HttpCode(200)
  @ApiOperation({ operationId: 'takeTask', summary: 'Атомарно взять задачу (токен агента)' })
  @ApiOkResponse({ type: TaskCardDto })
  takeTask(@CurrentActor() actor: Actor, @Param('taskId') taskId: string, @Body() dto: TakeTaskDto) {
    return this.workItems.takeTask(actor, taskId, dto?.statusId);
  }

  @Post('tasks/:taskId/dependencies')
  @ApiOperation({ operationId: 'addTaskDependency', summary: 'Добавить зависимость задачи' })
  @ApiCreatedResponse({ type: TaskDependencyDto })
  addTaskDependency(
    @CurrentActor() actor: Actor,
    @Param('taskId') taskId: string,
    @Body() dto: CreateTaskDependencyDto,
  ) {
    return this.workItems.addTaskDependency(actor, taskId, dto.predecessorTaskId);
  }

  @Delete('tasks/:taskId/dependencies/:predecessorTaskId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeTaskDependency', summary: 'Удалить зависимость задачи' })
  @ApiNoContentResponse()
  async removeTaskDependency(
    @CurrentActor() actor: Actor,
    @Param('taskId') taskId: string,
    @Param('predecessorTaskId') predecessorTaskId: string,
  ) {
    await this.workItems.removeTaskDependency(actor, taskId, predecessorTaskId);
  }
}
