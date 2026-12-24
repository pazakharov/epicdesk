import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import type { Actor } from '../access/actor.js';
import { AccessPolicy } from '../access/access-policy.service.js';
import { badRequest, conflict, forbidden, notFound } from '../common/exceptions.js';
import type {
  EpicDto,
  ProjectTreeDto,
  StoryDependencyDto,
  StoryDto,
  TaskCardDto,
  TaskDependencyDto,
  TaskSummaryDto,
} from '../common/models.dto.js';
import { DB, type DbConn } from '../db/db.module.js';
import {
  agentTokenProjects,
  agentTokens,
  boards,
  epics,
  projectMembers,
  projectStatuses,
  projects,
  sprints,
  stories,
  storyDependencies,
  taskDependencies,
  tasks,
} from '../db/schema.js';
import {
  findEpicContext,
  findStoryContext,
  findTaskContext,
  loadProjectTree,
  loadTaskCard,
  loadTaskSummaries,
} from './work-items.query.js';
import { canAgentSetStatus } from '../access/access-matrix.js';
import {
  canMoveTaskOutOfNew,
  isStorySprintDependencySatisfied,
  normalizeStoryPoints,
  planTakeTask,
  selectTakeStatus,
  wouldCreateCycle,
} from './work-items.rules.js';

function requireTitle(value: string): string {
  const title = value.trim();
  if (!title) {
    throw badRequest('VALIDATION_ERROR', 'Название обязательно', [{ field: 'title', message: 'Введите название' }]);
  }
  return title;
}

function normalizeDescription(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function requireStoryPoints(value: number | null): number | null {
  const result = normalizeStoryPoints(value);
  if (!result.ok) {
    throw badRequest('VALIDATION_ERROR', 'Некорректное значение story points', [
      { field: 'storyPoints', message: result.message },
    ]);
  }
  return result.value;
}

function epicToDto(row: typeof epics.$inferSelect): EpicDto {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildEdges(rows: { dependentId: string; predecessorId: string }[]): Map<string, string[]> {
  const edges = new Map<string, string[]>();
  for (const row of rows) {
    const list = edges.get(row.dependentId) ?? [];
    list.push(row.predecessorId);
    edges.set(row.dependentId, list);
  }
  return edges;
}

@Injectable()
export class WorkItemsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  // ---------- чтение ----------

  async tree(actor: Actor, projectId: string): Promise<ProjectTreeDto> {
    await this.policy.assertRead(actor, projectId);
    return loadProjectTree(this.db, projectId);
  }

  async getTask(actor: Actor, taskId: string): Promise<TaskCardDto> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertRead(actor, ctx.projectId);
    const card = await loadTaskCard(this.db, taskId, actor);
    if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    return card;
  }

  // ---------- эпики ----------

  async createEpic(actor: Actor, projectId: string, dto: { title: string; description?: string }): Promise<EpicDto> {
    await this.policy.assertWrite(actor, projectId, 'create_content');
    const now = new Date();
    const [created] = await this.db
      .insert(epics)
      .values({
        projectId,
        title: requireTitle(dto.title),
        description: normalizeDescription(dto.description) ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return epicToDto(created);
  }

  async updateEpic(actor: Actor, epicId: string, dto: { title?: string; description?: string }): Promise<EpicDto> {
    const ctx = await findEpicContext(this.db, epicId);
    if (!ctx) throw notFound('EPIC_NOT_FOUND', 'Эпик не найден');
    await this.policy.assertWrite(actor, ctx.projectId, 'update_content');
    const updates: Partial<typeof epics.$inferInsert> = { updatedAt: new Date() };
    if (dto.title !== undefined) updates.title = requireTitle(dto.title);
    const description = normalizeDescription(dto.description);
    if (description !== undefined) updates.description = description;
    const [updated] = await this.db.update(epics).set(updates).where(eq(epics.id, epicId)).returning();
    return epicToDto(updated);
  }

  async deleteEpic(actor: Actor, epicId: string): Promise<void> {
    const ctx = await findEpicContext(this.db, epicId);
    if (!ctx) throw notFound('EPIC_NOT_FOUND', 'Эпик не найден');
    await this.policy.assertWrite(actor, ctx.projectId, 'delete_content');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [locked] = await tx.select().from(epics).where(eq(epics.id, epicId)).limit(1).for('update');
      if (!locked) throw notFound('EPIC_NOT_FOUND', 'Эпик не найден');
      const [storyCount] = await tx.select({ value: count() }).from(stories).where(eq(stories.epicId, epicId));
      if (Number(storyCount?.value ?? 0) > 0) {
        throw conflict('EPIC_NOT_EMPTY', 'Нельзя удалить эпик, в котором есть истории');
      }
      const now = new Date();
      await tx
        .update(boards)
        .set({ filterType: 'all', filterEpicId: null, filterSprintId: null, updatedAt: now })
        .where(eq(boards.filterEpicId, epicId));
      await tx.delete(epics).where(eq(epics.id, epicId));
    });
  }

  // ---------- истории ----------

  private async storyNode(conn: DbConn, projectId: string, storyId: string): Promise<StoryDto> {
    const tree = await loadProjectTree(conn, projectId);
    for (const epic of tree.epics) {
      const story = epic.stories.find((item) => item.id === storyId);
      if (story) return story;
    }
    throw notFound('STORY_NOT_FOUND', 'История не найдена');
  }

  async createStory(
    actor: Actor,
    epicId: string,
    dto: { title: string; description?: string; storyPoints?: number | null },
  ): Promise<StoryDto> {
    const ctx = await findEpicContext(this.db, epicId);
    if (!ctx) throw notFound('EPIC_NOT_FOUND', 'Эпик не найден');
    await this.policy.assertWrite(actor, ctx.projectId, 'create_content');
    const now = new Date();
    const [created] = await this.db
      .insert(stories)
      .values({
        epicId,
        title: requireTitle(dto.title),
        description: normalizeDescription(dto.description) ?? null,
        storyPoints: dto.storyPoints === undefined ? null : requireStoryPoints(dto.storyPoints),
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: stories.id });
    return this.storyNode(this.db, ctx.projectId, created.id);
  }

  async updateStory(
    actor: Actor,
    storyId: string,
    dto: { title?: string; description?: string; epicId?: string; storyPoints?: number | null },
  ): Promise<StoryDto> {
    const ctx = await findStoryContext(this.db, storyId);
    if (!ctx) throw notFound('STORY_NOT_FOUND', 'История не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'update_content');
    const updates: Partial<typeof stories.$inferInsert> = { updatedAt: new Date() };
    if (dto.title !== undefined) updates.title = requireTitle(dto.title);
    const description = normalizeDescription(dto.description);
    if (description !== undefined) updates.description = description;
    if (dto.storyPoints !== undefined) updates.storyPoints = requireStoryPoints(dto.storyPoints);
    if (dto.epicId !== undefined) {
      const targetEpic = await findEpicContext(this.db, dto.epicId);
      if (!targetEpic) throw notFound('EPIC_NOT_FOUND', 'Эпик не найден');
      if (targetEpic.projectId !== ctx.projectId) {
        throw badRequest('EPIC_FOREIGN_PROJECT', 'Историю можно перенести только в эпик того же проекта');
      }
      updates.epicId = dto.epicId;
    }
    await this.db.update(stories).set(updates).where(eq(stories.id, storyId));
    return this.storyNode(this.db, ctx.projectId, storyId);
  }

  async deleteStory(actor: Actor, storyId: string): Promise<void> {
    const ctx = await findStoryContext(this.db, storyId);
    if (!ctx) throw notFound('STORY_NOT_FOUND', 'История не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'delete_content');
    await this.db.delete(stories).where(eq(stories.id, storyId));
  }

  // ---------- задачи ----------

  private async validateAssignee(
    conn: DbConn,
    projectId: string,
    userId: string | null,
    agentId: string | null,
  ): Promise<void> {
    if (userId && agentId) {
      throw badRequest('VALIDATION_ERROR', 'Исполнителем может быть только один человек или один агент', [
        { field: 'assigneeAgentId', message: 'Выберите только одного исполнителя' },
      ]);
    }
    if (userId) {
      const [member] = await conn
        .select({ userId: projectMembers.userId })
        .from(projectMembers)
        .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
        .limit(1);
      if (!member) {
        throw badRequest('ASSIGNEE_NOT_MEMBER', 'Исполнитель не является участником проекта', [
          { field: 'assigneeUserId', message: 'Пользователь не состоит в проекте' },
        ]);
      }
    }
    if (agentId) {
      const [active] = await conn
        .select({ id: agentTokens.id })
        .from(agentTokens)
        .innerJoin(agentTokenProjects, eq(agentTokenProjects.tokenId, agentTokens.id))
        .innerJoin(projectMembers, eq(projectMembers.userId, agentTokens.ownerUserId))
        .where(
          and(
            eq(agentTokens.agentId, agentId),
            eq(agentTokenProjects.projectId, projectId),
            eq(projectMembers.projectId, projectId),
            isNull(agentTokens.revokedAt),
          ),
        )
        .limit(1);
      if (!active) {
        throw badRequest('ASSIGNEE_TOKEN_INACTIVE', 'У агента нет действующего токена на этот проект', [
          { field: 'assigneeAgentId', message: 'Выберите агента с действующим токеном на проект' },
        ]);
      }
    }
  }

  async createTask(
    actor: Actor,
    storyId: string,
    dto: { title: string; description?: string; assigneeUserId?: string | null; assigneeAgentId?: string | null },
  ): Promise<TaskCardDto> {
    const ctx = await findStoryContext(this.db, storyId);
    if (!ctx) throw notFound('STORY_NOT_FOUND', 'История не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'create_content');
    const title = requireTitle(dto.title);
    const description = normalizeDescription(dto.description) ?? null;
    const assigneeUserId = dto.assigneeUserId ?? null;
    const assigneeAgentId = dto.assigneeAgentId ?? null;

    return this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [newStatus] = await tx
        .select()
        .from(projectStatuses)
        .where(and(eq(projectStatuses.projectId, ctx.projectId), eq(projectStatuses.systemKey, 'new')))
        .limit(1);
      if (!newStatus) throw conflict('NEW_STATUS_MISSING', 'В проекте отсутствует системный статус «Новая»');
      await this.validateAssignee(tx, ctx.projectId, assigneeUserId, assigneeAgentId);
      const now = new Date();
      const [created] = await tx
        .insert(tasks)
        .values({
          storyId,
          statusId: newStatus.id,
          title,
          description,
          assigneeUserId,
          assigneeAgentId,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: tasks.id });
      const card = await loadTaskCard(tx, created.id, actor);
      if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
      return card;
    });
  }

  async updateTask(
    actor: Actor,
    taskId: string,
    dto: {
      title?: string;
      description?: string;
      statusId?: string;
      assigneeUserId?: string | null;
      assigneeAgentId?: string | null;
    },
  ): Promise<TaskCardDto> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    const hasContentFields =
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.assigneeUserId !== undefined ||
      dto.assigneeAgentId !== undefined;
    await this.policy.assertWrite(actor, ctx.projectId, hasContentFields ? 'update_content' : 'set_status');

    return this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [fresh] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).limit(1).for('update');
      if (!fresh) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');

      const updates: Partial<typeof tasks.$inferInsert> = { updatedAt: new Date() };
      let hasUpdates = false;

      if (dto.title !== undefined) {
        updates.title = requireTitle(dto.title);
        hasUpdates = true;
      }
      const description = normalizeDescription(dto.description);
      if (description !== undefined) {
        updates.description = description;
        hasUpdates = true;
      }

      if (dto.statusId !== undefined) {
        const [target] = await tx
          .select()
          .from(projectStatuses)
          .where(and(eq(projectStatuses.id, dto.statusId), eq(projectStatuses.projectId, ctx.projectId)))
          .limit(1);
        if (!target) throw notFound('STATUS_NOT_FOUND', 'Статус не найден в проекте');
        if (actor.kind === 'agent' && !canAgentSetStatus(target.systemKey)) {
          throw forbidden('AGENT_CANNOT_COMPLETE', 'Агент не может перевести задачу в статус «Выполнена»');
        }
        if (target.id !== fresh.statusId) {
          const [current] = await tx
            .select()
            .from(projectStatuses)
            .where(eq(projectStatuses.id, fresh.statusId))
            .limit(1);
          let incompletePredecessorIds: string[] = [];
          if (current?.systemKey === 'new') {
            const rows = await tx
              .select({ id: tasks.id })
              .from(taskDependencies)
              .innerJoin(tasks, eq(tasks.id, taskDependencies.predecessorTaskId))
              .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
              .where(
                and(
                  eq(taskDependencies.taskId, taskId),
                  or(isNull(projectStatuses.systemKey), ne(projectStatuses.systemKey, 'done')),
                ),
              );
            incompletePredecessorIds = rows.map((row) => row.id);
          }
          if (!canMoveTaskOutOfNew(current?.systemKey, target.id, fresh.statusId, incompletePredecessorIds)) {
            throw conflict(
              'DEPENDENCY_BLOCKED',
              'Задача не может покинуть статус «Новая», пока все задачи-предшественники не выполнены',
              incompletePredecessorIds.map((id) => ({
                field: 'statusId',
                message: `Предшественник ${id} ещё не выполнен`,
              })),
            );
          }
          updates.statusId = target.id;
          hasUpdates = true;
        }
      }

      if (dto.assigneeUserId !== undefined || dto.assigneeAgentId !== undefined) {
        const userId = dto.assigneeUserId ?? null;
        const agentId = dto.assigneeAgentId ?? null;
        await this.validateAssignee(tx, ctx.projectId, userId, agentId);
        updates.assigneeUserId = userId;
        updates.assigneeAgentId = agentId;
        hasUpdates = true;
      }

      if (hasUpdates) {
        await tx.update(tasks).set(updates).where(eq(tasks.id, taskId));
      }
      const card = await loadTaskCard(tx, taskId, actor);
      if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
      return card;
    });
  }

  async deleteTask(actor: Actor, taskId: string): Promise<void> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'delete_content');
    await this.db.delete(tasks).where(eq(tasks.id, taskId));
  }

  async takeTask(actor: Actor, taskId: string, requestedStatusId?: string): Promise<TaskCardDto> {
    this.policy.requireAgent(actor);
    if (actor.kind !== 'agent') throw forbidden('AGENT_ONLY', 'Взять задачу может только агент');
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertRead(actor, ctx.projectId);

    return this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [fresh] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).limit(1).for('update');
      if (!fresh) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');

      if (fresh.assigneeUserId || (fresh.assigneeAgentId && fresh.assigneeAgentId !== actor.agentId)) {
        throw conflict('TASK_ALREADY_TAKEN', 'Задача уже назначена другому исполнителю');
      }

      const statuses = await tx
        .select()
        .from(projectStatuses)
        .where(eq(projectStatuses.projectId, ctx.projectId))
        .orderBy(asc(projectStatuses.position));
      const choice = selectTakeStatus(statuses, requestedStatusId);
      if (!choice.ok) {
        if (choice.code === 'STATUS_NOT_FOUND') throw notFound(choice.code, choice.message);
        throw conflict(choice.code, choice.message);
      }
      const target = choice.status;

      const current = statuses.find((status) => status.id === fresh.statusId);
      let incompletePredecessorIds: string[] = [];
      if (current?.systemKey === 'new' && target.id !== current.id) {
        const incomplete = await tx
          .select({ id: tasks.id })
          .from(taskDependencies)
          .innerJoin(tasks, eq(tasks.id, taskDependencies.predecessorTaskId))
          .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
          .where(
            and(
              eq(taskDependencies.taskId, taskId),
              or(isNull(projectStatuses.systemKey), ne(projectStatuses.systemKey, 'done')),
            ),
          );
        incompletePredecessorIds = incomplete.map((item) => item.id);
      }
      const plan = planTakeTask(
        {
          assigneeUserId: fresh.assigneeUserId,
          assigneeAgentId: fresh.assigneeAgentId,
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds,
        },
        actor.agentId,
      );
      if (!plan.ok) throw conflict(plan.code, plan.message);

      const now = new Date();
      const [updated] = await tx
        .update(tasks)
        .set({
          assigneeAgentId: actor.agentId,
          assigneeUserId: null,
          statusId: target.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(tasks.id, taskId),
            isNull(tasks.assigneeUserId),
            or(isNull(tasks.assigneeAgentId), eq(tasks.assigneeAgentId, actor.agentId)),
          ),
        )
        .returning({ id: tasks.id });
      if (!updated) throw conflict('TASK_ALREADY_TAKEN', 'Задачу уже забрал другой исполнитель');

      const card = await loadTaskCard(tx, taskId, actor);
      if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
      return card;
    });
  }

  // ---------- зависимости задач ----------

  async addTaskDependency(actor: Actor, taskId: string, predecessorTaskId: string): Promise<TaskDependencyDto> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'manage_dependencies');
    const predCtx = await findTaskContext(this.db, predecessorTaskId);
    if (!predCtx) throw notFound('TASK_NOT_FOUND', 'Задача-предшественник не найдена');
    if (predCtx.projectId !== ctx.projectId) {
      throw badRequest('DEPENDENCY_FOREIGN_PROJECT', 'Зависимость допускается только внутри одного проекта');
    }
    if (taskId === predecessorTaskId) {
      throw conflict('SELF_DEPENDENCY', 'Задача не может зависеть от самой себя');
    }

    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, ctx.projectId)).for('update');

      const locked = await tx
        .select({ task: tasks, status: projectStatuses })
        .from(tasks)
        .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
        .where(inArray(tasks.id, [taskId, predecessorTaskId]))
        .orderBy(asc(tasks.id))
        .for('update');
      if (locked.length !== 2) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
      const dependent = locked.find((row) => row.task.id === taskId);
      const predecessor = locked.find((row) => row.task.id === predecessorTaskId);
      if (!dependent || !predecessor) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');

      if (dependent.status.systemKey !== 'new' && predecessor.status.systemKey !== 'done') {
        throw conflict(
          'DEPENDENCY_BLOCKED',
          'Нельзя добавить невыполненного предшественника задаче, которая уже покинула статус «Новая»',
        );
      }

      const [existing] = await tx
        .select({ taskId: taskDependencies.taskId })
        .from(taskDependencies)
        .where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.predecessorTaskId, predecessorTaskId)))
        .limit(1);
      if (existing) throw conflict('DEPENDENCY_EXISTS', 'Такая зависимость уже существует');

      const edgeRows = await tx
        .select({ dependentId: taskDependencies.taskId, predecessorId: taskDependencies.predecessorTaskId })
        .from(taskDependencies)
        .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
        .innerJoin(stories, eq(stories.id, tasks.storyId))
        .innerJoin(epics, eq(epics.id, stories.epicId))
        .where(eq(epics.projectId, ctx.projectId));
      const edges = buildEdges(edgeRows);
      if (wouldCreateCycle(edges, taskId, predecessorTaskId)) {
        throw conflict('DEPENDENCY_CYCLE', 'Зависимость создаёт циклическую цепочку');
      }

      await tx.insert(taskDependencies).values({ taskId, predecessorTaskId });
    });

    return { taskId, predecessorTaskId };
  }

  async removeTaskDependency(actor: Actor, taskId: string, predecessorTaskId: string): Promise<void> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'delete_content');
    const deleted = await this.db
      .delete(taskDependencies)
      .where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.predecessorTaskId, predecessorTaskId)))
      .returning({ taskId: taskDependencies.taskId });
    if (deleted.length === 0) throw notFound('DEPENDENCY_NOT_FOUND', 'Зависимость не найдена');
  }

  // ---------- зависимости историй ----------

  async addStoryDependency(actor: Actor, storyId: string, predecessorStoryId: string): Promise<StoryDependencyDto> {
    const ctx = await findStoryContext(this.db, storyId);
    if (!ctx) throw notFound('STORY_NOT_FOUND', 'История не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'manage_dependencies');
    const predCtx = await findStoryContext(this.db, predecessorStoryId);
    if (!predCtx) throw notFound('STORY_NOT_FOUND', 'История-предшественник не найдена');
    if (predCtx.projectId !== ctx.projectId) {
      throw badRequest('DEPENDENCY_FOREIGN_PROJECT', 'Зависимость допускается только внутри одного проекта');
    }
    if (storyId === predecessorStoryId) {
      throw conflict('SELF_DEPENDENCY', 'История не может зависеть от самой себя');
    }

    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, ctx.projectId)).for('update');

      const locked = await tx
        .select()
        .from(stories)
        .where(inArray(stories.id, [storyId, predecessorStoryId]))
        .orderBy(asc(stories.id))
        .for('update');
      if (locked.length !== 2) throw notFound('STORY_NOT_FOUND', 'История не найдена');
      const dependent = locked.find((row) => row.id === storyId);
      const predecessor = locked.find((row) => row.id === predecessorStoryId);
      if (!dependent || !predecessor) throw notFound('STORY_NOT_FOUND', 'История не найдена');

      const [existing] = await tx
        .select({ storyId: storyDependencies.storyId })
        .from(storyDependencies)
        .where(
          and(eq(storyDependencies.storyId, storyId), eq(storyDependencies.predecessorStoryId, predecessorStoryId)),
        )
        .limit(1);
      if (existing) throw conflict('DEPENDENCY_EXISTS', 'Такая зависимость уже существует');

      const edgeRows = await tx
        .select({ dependentId: storyDependencies.storyId, predecessorId: storyDependencies.predecessorStoryId })
        .from(storyDependencies)
        .innerJoin(stories, eq(stories.id, storyDependencies.storyId))
        .innerJoin(epics, eq(epics.id, stories.epicId))
        .where(eq(epics.projectId, ctx.projectId));
      const edges = buildEdges(edgeRows);
      if (wouldCreateCycle(edges, storyId, predecessorStoryId)) {
        throw conflict('DEPENDENCY_CYCLE', 'Зависимость создаёт циклическую цепочку');
      }

      if (dependent.sprintId) {
        const sprintIds = [dependent.sprintId, predecessor.sprintId].filter((id): id is string => Boolean(id));
        const sprintRows = await tx
          .select({ id: sprints.id, status: sprints.status })
          .from(sprints)
          .where(inArray(sprints.id, sprintIds));
        const byId = new Map(sprintRows.map((row) => [row.id, row]));
        const depSprint = byId.get(dependent.sprintId);
        const predSprint = predecessor.sprintId ? byId.get(predecessor.sprintId) : undefined;
        if (depSprint && depSprint.status !== 'completed') {
          const ok = isStorySprintDependencySatisfied(dependent.sprintId, [
            { sprintId: predecessor.sprintId, sprintStatus: predSprint?.status ?? null },
          ]);
          if (!ok) {
            throw conflict(
              'DEPENDENCY_BLOCKED',
              'История уже добавлена в спринт, а её предшественник не находится в этом или завершённом спринте',
            );
          }
        }
      }

      await tx.insert(storyDependencies).values({ storyId, predecessorStoryId });
    });

    return { storyId, predecessorStoryId };
  }

  async removeStoryDependency(actor: Actor, storyId: string, predecessorStoryId: string): Promise<void> {
    const ctx = await findStoryContext(this.db, storyId);
    if (!ctx) throw notFound('STORY_NOT_FOUND', 'История не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'delete_content');
    const deleted = await this.db
      .delete(storyDependencies)
      .where(
        and(eq(storyDependencies.storyId, storyId), eq(storyDependencies.predecessorStoryId, predecessorStoryId)),
      )
      .returning({ storyId: storyDependencies.storyId });
    if (deleted.length === 0) throw notFound('DEPENDENCY_NOT_FOUND', 'Зависимость не найдена');
  }

  async summaries(actor: Actor, projectId: string): Promise<TaskSummaryDto[]> {
    await this.policy.assertRead(actor, projectId);
    return loadTaskSummaries(this.db, projectId, { type: 'all' });
  }
}
