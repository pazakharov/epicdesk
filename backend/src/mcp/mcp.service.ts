import { Injectable, Logger } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { AgentActor } from '../access/actor.js';
import { forbidden, AppException, badRequest } from '../common/exceptions.js';
import { BoardsService } from '../boards/boards.service.js';
import { CommentsService } from '../comments/comments.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { WorkItemsService } from '../work-items/work-items.service.js';
import { buildAgentGuide } from './agent-guide.js';

type ToolHandler = (args: any) => Promise<unknown>;

const storyPointsSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(5),
  z.literal(8),
  z.literal(13),
  z.literal(21),
]);

@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);

  constructor(
    private readonly projects: ProjectsService,
    private readonly workItems: WorkItemsService,
    private readonly boards: BoardsService,
    private readonly comments: CommentsService,
  ) {}

  createServer(actor: AgentActor): McpServer {
    const server = new McpServer(
      { name: 'task-board-mcp', version: '1.0.0' },
      { instructions: buildAgentGuide(actor.extraPermission) },
    );

    const register = (
      name: string,
      description: string,
      inputSchema: z.ZodTypeAny,
      handler: ToolHandler,
    ): void => {
      server.registerTool(
        name,
        { description, inputSchema: inputSchema as any },
        (async (args: unknown) => {
          try {
            const data = await handler(args ?? {});
            return { content: [{ type: 'text' as const, text: JSON.stringify(data ?? null) }] };
          } catch (error) {
            if (error instanceof AppException) {
              return {
                isError: true,
                content: [
                  {
                    type: 'text' as const,
                    text: JSON.stringify({ code: error.code, message: error.detail, status: error.getStatus() }),
                  },
                ],
              };
            }
            this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
            return {
              isError: true,
              content: [
                {
                  type: 'text' as const,
                  text: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера' }),
                },
              ],
            };
          }
        }) as any,
      );
    };

    register(
      'get_agent_guide',
      'Справка по системе и правилам работы агента: структура проектов, статусы, зависимости, права текущего токена, порядок действий и ограничения. Вызовите в начале работы или при сомнениях.',
      z.object({}),
      async () => ({ guide: buildAgentGuide(actor.extraPermission) }),
    );

    register(
      'list_projects',
      'Список доступных проектов токена. Для каждого проекта возвращает участников, эпики и истории (id и названия) для последующих разрешённых действий.',
      z.object({}),
      async () => {
        const list = await this.projects.list(actor);
        const result = [];
        for (const project of list) {
          const tree = await this.workItems.tree(actor, project.id);
          const members = await this.projects.members(actor, project.id);
          result.push({
            ...project,
            members: members.members,
            epics: tree.epics.map((epic) => ({
              id: epic.id,
              title: epic.title,
              description: epic.description,
              stories: epic.stories.map((story) => ({
                id: story.id,
                title: story.title,
                description: story.description,
                storyPoints: story.storyPoints,
                sprintId: story.sprintId,
                sprintStatus: story.sprint?.status ?? null,
              })),
            })),
          });
        }
        return { projects: result };
      },
    );

    register(
      'list_boards',
      'Список досок доступных проектов (можно ограничить project_id). Доска показывает задачи по своему фильтру.',
      z.object({ project_id: z.string().uuid().optional() }),
      async (args: { project_id?: string }) => {
        let projects;
        if (args.project_id) {
          projects = [await this.projects.get(actor, args.project_id)];
        } else {
          projects = await this.projects.list(actor);
        }
        const boards = [];
        for (const project of projects) {
          boards.push(...(await this.boards.listBoards(actor, project.id)));
        }
        return { boards };
      },
    );

    register(
      'list_tasks',
      'Задачи доступных проектов. С project_id возвращает все задачи проекта, включая не показанные ни на одной доске. С board_id - задачи по фильтру доски. Без параметров - все доступные проекты.',
      z.object({
        project_id: z.string().uuid().optional(),
        board_id: z.string().uuid().optional(),
      }),
      async (args: { project_id?: string; board_id?: string }) => {
        if (args.board_id) {
          const view = await this.boards.getBoard(actor, args.board_id);
          return {
            source: 'board',
            board: view.board,
            project: view.project,
            statuses: view.statuses,
            tasks: view.tasks,
          };
        }
        if (args.project_id) {
          const project = await this.projects.get(actor, args.project_id);
          const statuses = await this.boards.listStatuses(actor, args.project_id);
          const tasks = await this.workItems.summaries(actor, args.project_id);
          return {
            source: 'project',
            project: { id: project.id, name: project.name, isClosed: project.isClosed },
            statuses,
            tasks,
          };
        }
        const list = await this.projects.list(actor);
        const groups = [];
        for (const project of list) {
          groups.push({
            project: { id: project.id, name: project.name, isClosed: project.isClosed },
            statuses: await this.boards.listStatuses(actor, project.id),
            tasks: await this.workItems.summaries(actor, project.id),
          });
        }
        return { projects: groups };
      },
    );

    register(
      'get_task',
      'Карточка задачи: история, эпик, спринт, статус, исполнитель, зависимости, блокеры и комментарии.',
      z.object({ task_id: z.string().uuid() }),
      async (args: { task_id: string }) => this.workItems.getTask(actor, args.task_id),
    );

    register(
      'take_task',
      'Атомарно взять задачу: только свободную или уже назначенную этому же агенту. Переводит в статус «В работе»; если такого статуса нет, требуется допустимый status_id (не «Новая» и не «Выполнена»).',
      z.object({
        task_id: z.string().uuid(),
        status_id: z.string().uuid().optional(),
      }),
      async (args: { task_id: string; status_id?: string }) =>
        this.workItems.takeTask(actor, args.task_id, args.status_id),
    );

    register(
      'set_task_status',
      'Сменить статус задачи на любой статус проекта, кроме «Выполнена». Задача из «Новая» не переводится, пока предшественники не выполнены.',
      z.object({ task_id: z.string().uuid(), status_id: z.string().uuid() }),
      async (args: { task_id: string; status_id: string }) =>
        this.workItems.updateTask(actor, args.task_id, { statusId: args.status_id }),
    );

    register(
      'add_comment',
      'Добавить комментарий к задаче доступного проекта. Автор - агент текущего токена.',
      z.object({ task_id: z.string().uuid(), body: z.string().min(1).max(5000) }),
      async (args: { task_id: string; body: string }) => this.comments.add(actor, args.task_id, args.body),
    );

    register(
      'update_comment',
      'Изменить свой комментарий агента.',
      z.object({ comment_id: z.string().uuid(), body: z.string().min(1).max(5000) }),
      async (args: { comment_id: string; body: string }) => this.comments.update(actor, args.comment_id, args.body),
    );

    register(
      'delete_comment',
      'Удалить свой комментарий агента.',
      z.object({ comment_id: z.string().uuid() }),
      async (args: { comment_id: string }) => {
        await this.comments.remove(actor, args.comment_id);
        return { deleted: true, commentId: args.comment_id };
      },
    );

    if (actor.extraPermission) {
      register(
        'create_epic',
        'Создать эпик в проекте токена (требуется дополнительное разрешение).',
        z.object({
          project_id: z.string().uuid(),
          title: z.string().min(1).max(300),
          description: z.string().max(5000).optional(),
        }),
        async (args: { project_id: string; title: string; description?: string }) =>
          this.workItems.createEpic(actor, args.project_id, { title: args.title, description: args.description }),
      );

      register(
        'update_epic',
        'Изменить название или описание эпика (требуется дополнительное разрешение).',
        z.object({
          epic_id: z.string().uuid(),
          title: z.string().min(1).max(300).optional(),
          description: z.string().max(5000).optional(),
        }),
        async (args: { epic_id: string; title?: string; description?: string }) =>
          this.workItems.updateEpic(actor, args.epic_id, { title: args.title, description: args.description }),
      );

      register(
        'create_story',
        'Создать пользовательскую историю в эпике (требуется дополнительное разрешение). Story points — 1, 2, 3, 5, 8, 13, 21 или null.',
        z.object({
          epic_id: z.string().uuid(),
          title: z.string().min(1).max(300),
          description: z.string().max(5000).optional(),
          story_points: storyPointsSchema.nullable().optional(),
        }),
        async (args: {
          epic_id: string;
          title: string;
          description?: string;
          story_points?: number | null;
        }) =>
          this.workItems.createStory(actor, args.epic_id, {
            title: args.title,
            description: args.description,
            storyPoints: args.story_points,
          }),
      );

      register(
        'update_story',
        'Изменить историю: название, описание, эпик в пределах проекта или story points (1, 2, 3, 5, 8, 13, 21; null очищает оценку). Требуется дополнительное разрешение.',
        z.object({
          story_id: z.string().uuid(),
          title: z.string().min(1).max(300).optional(),
          description: z.string().max(5000).optional(),
          epic_id: z.string().uuid().optional(),
          story_points: storyPointsSchema.nullable().optional(),
        }),
        async (args: {
          story_id: string;
          title?: string;
          description?: string;
          epic_id?: string;
          story_points?: number | null;
        }) =>
          this.workItems.updateStory(actor, args.story_id, {
            title: args.title,
            description: args.description,
            epicId: args.epic_id,
            storyPoints: args.story_points,
          }),
      );

      register(
        'create_task',
        'Создать задачу в истории (требуется дополнительное разрешение). Новая задача получает статус «Новая».',
        z.object({
          story_id: z.string().uuid(),
          title: z.string().min(1).max(300),
          description: z.string().max(5000).optional(),
          assignee_user_id: z.string().uuid().nullable().optional(),
          assignee_agent_id: z.string().uuid().nullable().optional(),
        }),
        async (args: {
          story_id: string;
          title: string;
          description?: string;
          assignee_user_id?: string | null;
          assignee_agent_id?: string | null;
        }) =>
          this.workItems.createTask(actor, args.story_id, {
            title: args.title,
            description: args.description,
            assigneeUserId: args.assignee_user_id,
            assigneeAgentId: args.assignee_agent_id,
          }),
      );

      register(
        'update_task',
        'Изменить задачу: название, описание, статус (кроме «Выполнена») или исполнителя (требуется дополнительное разрешение).',
        z.object({
          task_id: z.string().uuid(),
          title: z.string().min(1).max(300).optional(),
          description: z.string().max(5000).optional(),
          status_id: z.string().uuid().optional(),
          assignee_user_id: z.string().uuid().nullable().optional(),
          assignee_agent_id: z.string().uuid().nullable().optional(),
        }),
        async (args: {
          task_id: string;
          title?: string;
          description?: string;
          status_id?: string;
          assignee_user_id?: string | null;
          assignee_agent_id?: string | null;
        }) =>
          this.workItems.updateTask(actor, args.task_id, {
            title: args.title,
            description: args.description,
            statusId: args.status_id,
            assigneeUserId: args.assignee_user_id,
            assigneeAgentId: args.assignee_agent_id,
          }),
      );

      register(
        'add_story_dependency',
        'Добавить зависимость истории от другой истории того же проекта (требуется дополнительное разрешение). Циклы отклоняются.',
        z.object({
          story_id: z.string().uuid(),
          predecessor_story_id: z.string().uuid(),
        }),
        async (args: { story_id: string; predecessor_story_id: string }) =>
          this.workItems.addStoryDependency(actor, args.story_id, args.predecessor_story_id),
      );

      register(
        'add_task_dependency',
        'Добавить зависимость задачи от другой задачи того же проекта (требуется дополнительное разрешение). Циклы отклоняются.',
        z.object({
          task_id: z.string().uuid(),
          predecessor_task_id: z.string().uuid(),
        }),
        async (args: { task_id: string; predecessor_task_id: string }) =>
          this.workItems.addTaskDependency(actor, args.task_id, args.predecessor_task_id),
      );

      register(
        'set_task_assignee',
        'Назначить исполнителя задачи: участника проекта или агента с действующим токеном на проект, либо снять исполнителя (assignee_type=none). Требуется дополнительное разрешение.',
        z.object({
          task_id: z.string().uuid(),
          assignee_type: z.enum(['user', 'agent', 'none']),
          assignee_id: z.string().uuid().optional(),
        }),
        async (args: { task_id: string; assignee_type: 'user' | 'agent' | 'none'; assignee_id?: string }) => {
          if (args.assignee_type !== 'none' && !args.assignee_id) {
            throw badRequest('VALIDATION_ERROR', 'Укажите assignee_id для выбранного типа исполнителя', [
              { field: 'assignee_id', message: 'Укажите идентификатор исполнителя' },
            ]);
          }
          return this.workItems.updateTask(actor, args.task_id, {
            assigneeUserId: args.assignee_type === 'user' ? (args.assignee_id ?? null) : null,
            assigneeAgentId: args.assignee_type === 'agent' ? (args.assignee_id ?? null) : null,
          });
        },
      );
    }

    return server;
  }
}

export function assertAgentActor(actor: { kind: string }): asserts actor is AgentActor {
  if (actor.kind !== 'agent') {
    throw forbidden('AGENT_TOKEN_REQUIRED', 'MCP-сервер принимает только токены агента с префиксом agt_');
  }
}
