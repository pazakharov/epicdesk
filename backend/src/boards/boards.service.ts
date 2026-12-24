import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import type { Actor } from '../access/actor.js';
import { AccessPolicy } from '../access/access-policy.service.js';
import { badRequest, conflict, notFound } from '../common/exceptions.js';
import type {
  BoardDto,
  BoardViewDto,
  ProjectStatusDto,
} from '../common/models.dto.js';
import { DB, type DbConn } from '../db/db.module.js';
import { boards, epics, projectStatuses, projects, sprints, stories, tasks } from '../db/schema.js';
import { loadTaskSummaries, type TaskFilter } from '../work-items/work-items.query.js';

type BoardRow = typeof boards.$inferSelect;
type StatusRow = typeof projectStatuses.$inferSelect;

function requireName(value: string, field = 'name'): string {
  const name = value.trim();
  if (!name) {
    throw badRequest('VALIDATION_ERROR', 'Название обязательно', [{ field, message: 'Введите название' }]);
  }
  return name;
}

@Injectable()
export class BoardsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  // ---------- статусы ----------

  private async countTasksByStatus(conn: DbConn, projectId: string): Promise<Map<string, number>> {
    const rows = await conn
      .select({ statusId: tasks.statusId, value: count() })
      .from(tasks)
      .innerJoin(stories, eq(stories.id, tasks.storyId))
      .innerJoin(epics, eq(epics.id, stories.epicId))
      .where(eq(epics.projectId, projectId))
      .groupBy(tasks.statusId);
    return new Map(rows.map((row) => [row.statusId, Number(row.value)]));
  }

  private toStatusDto(status: StatusRow, taskCount: number): ProjectStatusDto {
    return {
      id: status.id,
      projectId: status.projectId,
      name: status.name,
      systemKey: status.systemKey,
      position: status.position,
      tasksCount: taskCount,
      createdAt: status.createdAt.toISOString(),
      updatedAt: status.updatedAt.toISOString(),
    };
  }

  async loadStatuses(conn: DbConn, projectId: string, withCounts = true): Promise<ProjectStatusDto[]> {
    const rows = await conn
      .select()
      .from(projectStatuses)
      .where(eq(projectStatuses.projectId, projectId))
      .orderBy(asc(projectStatuses.position), asc(projectStatuses.createdAt));
    const counts = withCounts ? await this.countTasksByStatus(conn, projectId) : new Map<string, number>();
    return rows.map((row) => this.toStatusDto(row, counts.get(row.id) ?? 0));
  }

  async listStatuses(actor: Actor, projectId: string): Promise<ProjectStatusDto[]> {
    await this.policy.assertRead(actor, projectId);
    return this.loadStatuses(this.db, projectId);
  }

  private async normalizePositions(tx: DbConn, orderedIds: string[]): Promise<void> {
    const now = new Date();
    for (let index = 0; index < orderedIds.length; index++) {
      await tx
        .update(projectStatuses)
        .set({ position: index, updatedAt: now })
        .where(eq(projectStatuses.id, orderedIds[index]));
    }
  }

  async createStatus(actor: Actor, projectId: string, rawName: string): Promise<ProjectStatusDto> {
    await this.policy.assertWrite(actor, projectId, 'manage_statuses');
    const name = requireName(rawName);
    const created = await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('update');
      const existing = await tx
        .select()
        .from(projectStatuses)
        .where(eq(projectStatuses.projectId, projectId))
        .orderBy(asc(projectStatuses.position), asc(projectStatuses.createdAt));
      if (existing.some((status) => status.name.trim().toLowerCase() === name.toLowerCase())) {
        throw conflict('STATUS_NAME_TAKEN', 'Статус с таким названием уже есть в проекте');
      }
      const done = existing.find((status) => status.systemKey === 'done');
      const now = new Date();
      let inserted: StatusRow;
      try {
        const [row] = await tx
          .insert(projectStatuses)
          .values({ projectId, name, systemKey: null, position: 0, createdAt: now, updatedAt: now })
          .returning();
        inserted = row;
      } catch (error) {
        if ((error as { code?: string })?.code === '23505') {
          throw conflict('STATUS_NAME_TAKEN', 'Статус с таким названием уже есть в проекте');
        }
        throw error;
      }
      const ordered = [
        ...existing.filter((status) => status.systemKey !== 'done').map((status) => status.id),
        inserted.id,
        ...(done ? [done.id] : []),
      ];
      await this.normalizePositions(tx, ordered);
      return inserted;
    });
    const statuses = await this.loadStatuses(this.db, projectId);
    const status = statuses.find((item) => item.id === created.id);
    if (!status) throw notFound('STATUS_NOT_FOUND', 'Статус не найден');
    return status;
  }

  async renameStatus(actor: Actor, statusId: string, rawName: string): Promise<ProjectStatusDto> {
    const [status] = await this.db.select().from(projectStatuses).where(eq(projectStatuses.id, statusId)).limit(1);
    if (!status) throw notFound('STATUS_NOT_FOUND', 'Статус не найден');
    await this.policy.assertWrite(actor, status.projectId, 'manage_statuses');
    if (status.systemKey !== null) {
      throw conflict('SYSTEM_STATUS_IMMUTABLE', 'Системный статус «Новая» или «Выполнена» нельзя переименовать');
    }
    const name = requireName(rawName);
    const [duplicate] = await this.db
      .select({ id: projectStatuses.id })
      .from(projectStatuses)
      .where(
        and(
          eq(projectStatuses.projectId, status.projectId),
          sql`lower(${projectStatuses.name}) = ${name.toLowerCase()}`,
          ne(projectStatuses.id, statusId),
        ),
      )
      .limit(1);
    if (duplicate) throw conflict('STATUS_NAME_TAKEN', 'Статус с таким названием уже есть в проекте');
    try {
      const [updated] = await this.db
        .update(projectStatuses)
        .set({ name, updatedAt: new Date() })
        .where(eq(projectStatuses.id, statusId))
        .returning();
      const counts = await this.countTasksByStatus(this.db, status.projectId);
      return this.toStatusDto(updated, counts.get(statusId) ?? 0);
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw conflict('STATUS_NAME_TAKEN', 'Статус с таким названием уже есть в проекте');
      }
      throw error;
    }
  }

  async deleteStatus(actor: Actor, statusId: string): Promise<void> {
    const [status] = await this.db.select().from(projectStatuses).where(eq(projectStatuses.id, statusId)).limit(1);
    if (!status) throw notFound('STATUS_NOT_FOUND', 'Статус не найден');
    await this.policy.assertWrite(actor, status.projectId, 'manage_statuses');
    if (status.systemKey !== null) {
      throw conflict('SYSTEM_STATUS_IMMUTABLE', 'Системный статус «Новая» или «Выполнена» нельзя удалить');
    }
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, status.projectId)).for('update');
      const [locked] = await tx
        .select()
        .from(projectStatuses)
        .where(eq(projectStatuses.id, statusId))
        .limit(1)
        .for('update');
      if (!locked) throw notFound('STATUS_NOT_FOUND', 'Статус не найден');
      const [taskCount] = await tx.select({ value: count() }).from(tasks).where(eq(tasks.statusId, statusId));
      if (Number(taskCount?.value ?? 0) > 0) {
        throw conflict('STATUS_HAS_TASKS', 'Нельзя удалить статус, пока в нём есть задачи. Сначала переведите их.');
      }
      await tx.delete(projectStatuses).where(eq(projectStatuses.id, statusId));
      const remaining = await tx
        .select({ id: projectStatuses.id })
        .from(projectStatuses)
        .where(eq(projectStatuses.projectId, status.projectId))
        .orderBy(asc(projectStatuses.position), asc(projectStatuses.createdAt));
      await this.normalizePositions(
        tx,
        remaining.map((item) => item.id),
      );
    });
  }

  async reorderStatuses(actor: Actor, projectId: string, statusIds: string[]): Promise<ProjectStatusDto[]> {
    await this.policy.assertWrite(actor, projectId, 'manage_statuses');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('update');
      const existing = await tx
        .select()
        .from(projectStatuses)
        .where(eq(projectStatuses.projectId, projectId))
        .orderBy(asc(projectStatuses.position), asc(projectStatuses.createdAt));
      const existingIds = new Set(existing.map((status) => status.id));
      const givenIds = new Set(statusIds);
      const complete = statusIds.length === existing.length && givenIds.size === statusIds.length && [...existingIds].every((id) => givenIds.has(id));
      const first = existing.find((status) => status.systemKey === 'new');
      const last = existing.find((status) => status.systemKey === 'done');
      if (!complete || !first || !last || statusIds[0] !== first.id || statusIds[statusIds.length - 1] !== last.id) {
        throw conflict(
          'STATUS_ORDER_INVALID',
          'Передайте все статусы проекта по одному разу: «Новая» должна быть первой, «Выполнена» - последней',
        );
      }
      await this.normalizePositions(tx, statusIds);
    });
    return this.loadStatuses(this.db, projectId);
  }

  // ---------- доски ----------

  private async countBoardTasks(
    conn: DbConn,
    projectId: string,
    filterType: 'all' | 'epic' | 'sprint',
    epicId: string | null,
    sprintId: string | null,
  ): Promise<number> {
    const conditions = [eq(epics.projectId, projectId)];
    if (filterType === 'epic') conditions.push(eq(stories.epicId, epicId ?? ''));
    if (filterType === 'sprint') conditions.push(eq(stories.sprintId, sprintId ?? ''));
    const [row] = await conn
      .select({ value: count() })
      .from(tasks)
      .innerJoin(stories, eq(stories.id, tasks.storyId))
      .innerJoin(epics, eq(epics.id, stories.epicId))
      .where(and(...conditions));
    return Number(row?.value ?? 0);
  }

  private async loadBoardDto(conn: DbConn, boardId: string): Promise<BoardDto | null> {
    const [row] = await conn
      .select({
        board: boards,
        epicTitle: epics.title,
        sprintName: sprints.name,
        sprintStatus: sprints.status,
      })
      .from(boards)
      .leftJoin(epics, eq(epics.id, boards.filterEpicId))
      .leftJoin(sprints, eq(sprints.id, boards.filterSprintId))
      .where(eq(boards.id, boardId))
      .limit(1);
    if (!row) return null;
    const taskCount = await this.countBoardTasks(
      conn,
      row.board.projectId,
      row.board.filterType,
      row.board.filterEpicId,
      row.board.filterSprintId,
    );
    return {
      id: row.board.id,
      projectId: row.board.projectId,
      name: row.board.name,
      filterType: row.board.filterType,
      filterEpicId: row.board.filterEpicId,
      filterSprintId: row.board.filterSprintId,
      filterEpicTitle: row.epicTitle ?? null,
      filterSprintName: row.sprintName ?? null,
      filterSprintStatus: row.sprintStatus ?? null,
      taskCount,
      createdAt: row.board.createdAt.toISOString(),
      updatedAt: row.board.updatedAt.toISOString(),
    };
  }

  async listBoards(actor: Actor, projectId: string): Promise<BoardDto[]> {
    await this.policy.assertRead(actor, projectId);
    const rows = await this.db
      .select({ id: boards.id })
      .from(boards)
      .where(eq(boards.projectId, projectId))
      .orderBy(asc(boards.createdAt), asc(boards.id));
    const result: BoardDto[] = [];
    for (const row of rows) {
      const dto = await this.loadBoardDto(this.db, row.id);
      if (dto) result.push(dto);
    }
    return result;
  }

  private async validateFilter(
    conn: DbConn,
    projectId: string,
    filterType: 'all' | 'epic' | 'sprint',
    epicId: string | null,
    sprintId: string | null,
  ): Promise<void> {
    if (filterType === 'all') {
      if (epicId || sprintId) {
        throw badRequest('VALIDATION_ERROR', 'Для фильтра «все задачи» не указывайте эпик или спринт', [
          { field: 'filterType', message: 'Фильтр all не принимает filterEpicId и filterSprintId' },
        ]);
      }
      return;
    }
    if (filterType === 'epic') {
      if (!epicId || sprintId) {
        throw badRequest('VALIDATION_ERROR', 'Для фильтра по эпику укажите filterEpicId и не указывайте спринт', [
          { field: 'filterEpicId', message: 'Выберите эпик проекта' },
        ]);
      }
      const [epic] = await conn.select({ projectId: epics.projectId }).from(epics).where(eq(epics.id, epicId)).limit(1);
      if (!epic || epic.projectId !== projectId) {
        throw badRequest('FILTER_EPIC_FOREIGN_PROJECT', 'Эпик не найден в этом проекте', [
          { field: 'filterEpicId', message: 'Выберите эпик этого проекта' },
        ]);
      }
      return;
    }
    if (!sprintId || epicId) {
      throw badRequest('VALIDATION_ERROR', 'Для фильтра по спринту укажите filterSprintId и не указывайте эпик', [
        { field: 'filterSprintId', message: 'Выберите спринт проекта' },
      ]);
    }
    const [sprint] = await conn
      .select({ projectId: sprints.projectId })
      .from(sprints)
      .where(eq(sprints.id, sprintId))
      .limit(1);
    if (!sprint || sprint.projectId !== projectId) {
      throw badRequest('FILTER_SPRINT_FOREIGN_PROJECT', 'Спринт не найден в этом проекте', [
        { field: 'filterSprintId', message: 'Выберите спринт этого проекта' },
      ]);
    }
  }

  async createBoard(
    actor: Actor,
    projectId: string,
    dto: { name: string; filterType: 'all' | 'epic' | 'sprint'; filterEpicId?: string | null; filterSprintId?: string | null },
  ): Promise<BoardDto> {
    await this.policy.assertWrite(actor, projectId, 'manage_boards');
    const name = requireName(dto.name);
    const epicId = dto.filterType === 'epic' ? (dto.filterEpicId ?? null) : null;
    const sprintId = dto.filterType === 'sprint' ? (dto.filterSprintId ?? null) : null;
    await this.validateFilter(this.db, projectId, dto.filterType, epicId, sprintId);
    const now = new Date();
    const [created] = await this.db
      .insert(boards)
      .values({
        projectId,
        name,
        filterType: dto.filterType,
        filterEpicId: epicId,
        filterSprintId: sprintId,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: boards.id });
    const board = await this.loadBoardDto(this.db, created.id);
    if (!board) throw notFound('BOARD_NOT_FOUND', 'Доска не найдена');
    return board;
  }

  private async boardContext(boardId: string): Promise<BoardRow> {
    const [board] = await this.db.select().from(boards).where(eq(boards.id, boardId)).limit(1);
    if (!board) throw notFound('BOARD_NOT_FOUND', 'Доска не найдена');
    return board;
  }

  async updateBoard(
    actor: Actor,
    boardId: string,
    dto: { name?: string; filterType?: 'all' | 'epic' | 'sprint'; filterEpicId?: string | null; filterSprintId?: string | null },
  ): Promise<BoardDto> {
    const board = await this.boardContext(boardId);
    await this.policy.assertWrite(actor, board.projectId, 'manage_boards');
    const name = dto.name !== undefined ? requireName(dto.name) : board.name;
    const nextType = dto.filterType ?? board.filterType;
    let nextEpicId: string | null = null;
    let nextSprintId: string | null = null;
    if (nextType === 'epic') {
      nextEpicId = dto.filterEpicId !== undefined ? dto.filterEpicId : board.filterEpicId;
    }
    if (nextType === 'sprint') {
      nextSprintId = dto.filterSprintId !== undefined ? dto.filterSprintId : board.filterSprintId;
    }
    await this.validateFilter(this.db, board.projectId, nextType, nextEpicId, nextSprintId);
    await this.db
      .update(boards)
      .set({
        name,
        filterType: nextType,
        filterEpicId: nextEpicId,
        filterSprintId: nextSprintId,
        updatedAt: new Date(),
      })
      .where(eq(boards.id, boardId));
    const updated = await this.loadBoardDto(this.db, boardId);
    if (!updated) throw notFound('BOARD_NOT_FOUND', 'Доска не найдена');
    return updated;
  }

  async deleteBoard(actor: Actor, boardId: string): Promise<void> {
    const board = await this.boardContext(boardId);
    await this.policy.assertWrite(actor, board.projectId, 'manage_boards');
    await this.db.delete(boards).where(eq(boards.id, boardId));
  }

  async getBoard(actor: Actor, boardId: string): Promise<BoardViewDto> {
    const board = await this.boardContext(boardId);
    const access = await this.policy.assertRead(actor, board.projectId);
    const boardDto = await this.loadBoardDto(this.db, boardId);
    if (!boardDto) throw notFound('BOARD_NOT_FOUND', 'Доска не найдена');
    const statuses = await this.loadStatuses(this.db, board.projectId);
    let filter: TaskFilter = { type: 'all' };
    if (board.filterType === 'epic') filter = { type: 'epic', epicId: board.filterEpicId ?? '' };
    else if (board.filterType === 'sprint') filter = { type: 'sprint', sprintId: board.filterSprintId ?? '' };
    const tasks = await loadTaskSummaries(this.db, board.projectId, filter);
    return {
      board: boardDto,
      project: { id: access.project.id, name: access.project.name, isClosed: access.project.isClosed },
      statuses,
      tasks,
    };
  }
}
