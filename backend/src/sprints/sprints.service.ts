import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { Actor } from '../access/actor.js';
import { AccessPolicy } from '../access/access-policy.service.js';
import { badRequest, conflict, notFound } from '../common/exceptions.js';
import type { SprintDto } from '../common/models.dto.js';
import { DB, type DbConn } from '../db/db.module.js';
import {
  boards,
  epics,
  projects,
  sprints,
  stories,
  storyDependencies,
} from '../db/schema.js';
import {
  areStorySprintDependentsSatisfied,
  isStorySprintDependencySatisfied,
} from '../work-items/work-items.rules.js';

type SprintRow = typeof sprints.$inferSelect;

function validateDate(value: string, field: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw badRequest('VALIDATION_ERROR', 'Некорректная дата', [{ field, message: 'Укажите дату в формате YYYY-MM-DD' }]);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw badRequest('VALIDATION_ERROR', 'Некорректная дата', [{ field, message: 'Такой даты не существует' }]);
  }
  return value;
}

function requireName(value: string): string {
  const name = value.trim();
  if (!name) {
    throw badRequest('VALIDATION_ERROR', 'Название спринта обязательно', [{ field: 'name', message: 'Введите название' }]);
  }
  return name;
}

@Injectable()
export class SprintsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  private async toDtos(conn: DbConn, rows: SprintRow[]): Promise<SprintDto[]> {
    const result: SprintDto[] = [];
    for (const sprint of rows) {
      const storyRows = await conn
        .select({
          storyId: stories.id,
          title: stories.title,
          epicTitle: epics.title,
          storyPoints: stories.storyPoints,
        })
        .from(stories)
        .innerJoin(epics, eq(epics.id, stories.epicId))
        .where(eq(stories.sprintId, sprint.id))
        .orderBy(asc(stories.createdAt), asc(stories.id));
      const totalStoryPoints = storyRows.reduce((sum, story) => sum + (story.storyPoints ?? 0), 0);
      result.push({
        id: sprint.id,
        projectId: sprint.projectId,
        name: sprint.name,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        status: sprint.status,
        storyCount: storyRows.length,
        totalStoryPoints,
        stories: storyRows,
        createdAt: sprint.createdAt.toISOString(),
        updatedAt: sprint.updatedAt.toISOString(),
      });
    }
    return result;
  }

  private async loadSprintDto(conn: DbConn, sprintId: string): Promise<SprintDto> {
    const [sprint] = await conn.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1);
    if (!sprint) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
    return (await this.toDtos(conn, [sprint]))[0];
  }

  private async findSprintOrThrow(sprintId: string): Promise<SprintRow> {
    const [sprint] = await this.db.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1);
    if (!sprint) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
    return sprint;
  }

  async list(actor: Actor, projectId: string): Promise<SprintDto[]> {
    this.policy.requireUser(actor);
    await this.policy.assertRead(actor, projectId);
    const rows = await this.db
      .select()
      .from(sprints)
      .where(eq(sprints.projectId, projectId))
      .orderBy(asc(sprints.startDate), asc(sprints.createdAt));
    return this.toDtos(this.db, rows);
  }

  async create(actor: Actor, projectId: string, dto: { name: string; startDate: string; endDate: string }): Promise<SprintDto> {
    await this.policy.assertWrite(actor, projectId, 'manage_sprints');
    const name = requireName(dto.name);
    const startDate = validateDate(dto.startDate, 'startDate');
    const endDate = validateDate(dto.endDate, 'endDate');
    if (endDate < startDate) {
      throw badRequest('VALIDATION_ERROR', 'Дата окончания не может быть раньше даты начала', [
        { field: 'endDate', message: 'Укажите дату не раньше даты начала' },
      ]);
    }
    const now = new Date();
    const [created] = await this.db
      .insert(sprints)
      .values({ projectId, name, startDate, endDate, status: 'planned', createdAt: now, updatedAt: now })
      .returning();
    return this.loadSprintDto(this.db, created.id);
  }

  async update(
    actor: Actor,
    sprintId: string,
    dto: { name?: string; startDate?: string; endDate?: string },
  ): Promise<SprintDto> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    if (sprint.status === 'completed') {
      throw conflict('SPRINT_COMPLETED', 'Завершённый спринт нельзя изменить');
    }
    const name = dto.name !== undefined ? requireName(dto.name) : sprint.name;
    const startDate = dto.startDate !== undefined ? validateDate(dto.startDate, 'startDate') : sprint.startDate;
    const endDate = dto.endDate !== undefined ? validateDate(dto.endDate, 'endDate') : sprint.endDate;
    if (endDate < startDate) {
      throw badRequest('VALIDATION_ERROR', 'Дата окончания не может быть раньше даты начала', [
        { field: 'endDate', message: 'Укажите дату не раньше даты начала' },
      ]);
    }
    await this.db
      .update(sprints)
      .set({ name, startDate, endDate, updatedAt: new Date() })
      .where(eq(sprints.id, sprintId));
    return this.loadSprintDto(this.db, sprintId);
  }

  async remove(actor: Actor, sprintId: string): Promise<void> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, sprint.projectId)).for('update');
      const [locked] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1).for('update');
      if (!locked) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
      if (locked.status !== 'planned') {
        throw conflict('SPRINT_NOT_PLANNED', 'Удалить можно только запланированный спринт');
      }
      const [storyCount] = await tx.select({ value: count() }).from(stories).where(eq(stories.sprintId, sprintId));
      if (Number(storyCount?.value ?? 0) > 0) {
        throw conflict('SPRINT_NOT_EMPTY', 'Нельзя удалить спринт, в котором есть истории');
      }
      const now = new Date();
      await tx
        .update(boards)
        .set({ filterType: 'all', filterEpicId: null, filterSprintId: null, updatedAt: now })
        .where(eq(boards.filterSprintId, sprintId));
      await tx.delete(sprints).where(eq(sprints.id, sprintId));
    });
  }

  async activate(actor: Actor, sprintId: string): Promise<SprintDto> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, sprint.projectId)).for('update');
      const [locked] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1).for('update');
      if (!locked) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
      if (locked.status !== 'planned') {
        throw conflict('INVALID_SPRINT_TRANSITION', 'Активным можно сделать только запланированный спринт');
      }
      const [active] = await tx
        .select({ id: sprints.id })
        .from(sprints)
        .where(and(eq(sprints.projectId, sprint.projectId), eq(sprints.status, 'active'), ne(sprints.id, sprintId)))
        .limit(1);
      if (active) {
        throw conflict('SPRINT_ALREADY_ACTIVE', 'В проекте уже есть активный спринт. Сначала завершите его.');
      }
      await tx.update(sprints).set({ status: 'active', updatedAt: new Date() }).where(eq(sprints.id, sprintId));
    });
    return this.loadSprintDto(this.db, sprintId);
  }

  async complete(actor: Actor, sprintId: string): Promise<SprintDto> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, sprint.projectId)).for('update');
      const [locked] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1).for('update');
      if (!locked) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
      if (locked.status !== 'active') {
        throw conflict('INVALID_SPRINT_TRANSITION', 'Завершить можно только активный спринт');
      }
      await tx.update(sprints).set({ status: 'completed', updatedAt: new Date() }).where(eq(sprints.id, sprintId));
    });
    return this.loadSprintDto(this.db, sprintId);
  }

  async addStory(actor: Actor, sprintId: string, storyId: string): Promise<SprintDto> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, sprint.projectId)).for('update');
      const [lockedSprint] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1).for('update');
      if (!lockedSprint) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
      const [lockedStory] = await tx.select().from(stories).where(eq(stories.id, storyId)).limit(1).for('update');
      if (!lockedStory) throw notFound('STORY_NOT_FOUND', 'История не найдена');
      const [epic] = await tx.select({ projectId: epics.projectId }).from(epics).where(eq(epics.id, lockedStory.epicId)).limit(1);
      if (!epic || epic.projectId !== lockedSprint.projectId) {
        throw badRequest('STORY_FOREIGN_PROJECT', 'История не принадлежит проекту спринта');
      }

      if (lockedSprint.status === 'completed') {
        throw conflict('SPRINT_COMPLETED_CANNOT_ADD', 'В завершённый спринт нельзя добавить историю');
      }
      if (lockedStory.sprintId === sprintId) return;

      if (lockedStory.sprintId) {
        const [currentSprint] = await tx
          .select()
          .from(sprints)
          .where(eq(sprints.id, lockedStory.sprintId))
          .limit(1);
        if (currentSprint?.status === 'completed' && lockedSprint.status !== 'planned') {
          throw conflict(
            'SPRINT_TRANSFER_PLANNED_ONLY',
            'Из завершённого спринта историю можно перенести только в запланированный',
          );
        }
      }

      const predRows = await tx
        .select({
          sprintId: stories.sprintId,
          sprintStatus: sprints.status,
        })
        .from(storyDependencies)
        .innerJoin(stories, eq(stories.id, storyDependencies.predecessorStoryId))
        .leftJoin(sprints, eq(sprints.id, stories.sprintId))
        .where(eq(storyDependencies.storyId, storyId));
      const predecessors = predRows.map((row) => ({ sprintId: row.sprintId, sprintStatus: row.sprintStatus }));
      if (!isStorySprintDependencySatisfied(sprintId, predecessors)) {
        throw conflict(
          'DEPENDENCY_BLOCKED',
          'Историю нельзя добавить в спринт, пока история-предшественник не находится в этом же или завершённом спринте',
        );
      }

      const dependentRows = await tx
        .select({
          sprintId: stories.sprintId,
          sprintStatus: sprints.status,
        })
        .from(storyDependencies)
        .innerJoin(stories, eq(stories.id, storyDependencies.storyId))
        .leftJoin(sprints, eq(sprints.id, stories.sprintId))
        .where(eq(storyDependencies.predecessorStoryId, storyId));
      const targetSprint = { id: lockedSprint.id, status: lockedSprint.status };
      if (!areStorySprintDependentsSatisfied(targetSprint, dependentRows)) {
        throw conflict(
          'DEPENDENCY_BLOCKED',
          'Историю-предшественника нельзя перенести в другой спринт, пока от неё зависят истории в другом незавершённом спринте',
        );
      }

      await tx.update(stories).set({ sprintId, updatedAt: new Date() }).where(eq(stories.id, storyId));
    });
    return this.loadSprintDto(this.db, sprintId);
  }

  async removeStory(actor: Actor, sprintId: string, storyId: string): Promise<SprintDto> {
    const sprint = await this.findSprintOrThrow(sprintId);
    await this.policy.assertWrite(actor, sprint.projectId, 'manage_sprints');
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, sprint.projectId)).for('update');
      const [lockedSprint] = await tx.select().from(sprints).where(eq(sprints.id, sprintId)).limit(1).for('update');
      if (!lockedSprint) throw notFound('SPRINT_NOT_FOUND', 'Спринт не найден');
      if (lockedSprint.status === 'completed') {
        throw conflict(
          'SPRINT_COMPLETED_REMOVE_FORBIDDEN',
          'Из завершённого спринта историю можно только перенести в запланированный',
        );
      }
      const [lockedStory] = await tx.select().from(stories).where(eq(stories.id, storyId)).limit(1).for('update');
      if (!lockedStory) throw notFound('STORY_NOT_FOUND', 'История не найдена');
      if (lockedStory.sprintId !== sprintId) {
        throw conflict('STORY_NOT_IN_SPRINT', 'История не входит в этот спринт');
      }
      const dependentRows = await tx
        .select({
          sprintId: stories.sprintId,
          sprintStatus: sprints.status,
        })
        .from(storyDependencies)
        .innerJoin(stories, eq(stories.id, storyDependencies.storyId))
        .leftJoin(sprints, eq(sprints.id, stories.sprintId))
        .where(eq(storyDependencies.predecessorStoryId, storyId));
      if (!areStorySprintDependentsSatisfied(null, dependentRows)) {
        throw conflict(
          'DEPENDENCY_BLOCKED',
          'Историю-предшественника нельзя убрать из спринта, пока от неё зависят истории в незавершённом спринте',
        );
      }
      await tx.update(stories).set({ sprintId: null, updatedAt: new Date() }).where(eq(stories.id, storyId));
    });
    return this.loadSprintDto(this.db, sprintId);
  }
}
