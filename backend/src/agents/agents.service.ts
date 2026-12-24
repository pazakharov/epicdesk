import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Actor } from '../access/actor.js';
import { AccessPolicy } from '../access/access-policy.service.js';
import { randomToken, sha256Hex } from '../common/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../common/exceptions.js';
import type {
  AgentDto,
  AgentTokenDto,
  IssuedAgentTokenDto,
} from '../common/models.dto.js';
import { DB, type DbConn } from '../db/db.module.js';
import {
  agentTokenProjects,
  agentTokens,
  agents,
  projectMembers,
  projects,
  tasks,
} from '../db/schema.js';

type AgentRow = typeof agents.$inferSelect;

function requireText(value: string, field: string, message: string): string {
  const text = value.trim();
  if (!text) throw badRequest('VALIDATION_ERROR', message, [{ field, message }]);
  return text;
}

@Injectable()
export class AgentsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  private async counts(agentId: string): Promise<{ taskCount: number; activeTokenCount: number }> {
    const [taskRow, tokenRow] = await Promise.all([
      this.db.select({ value: count() }).from(tasks).where(eq(tasks.assigneeAgentId, agentId)),
      this.db
        .select({ value: count() })
        .from(agentTokens)
        .where(and(eq(agentTokens.agentId, agentId), isNull(agentTokens.revokedAt))),
    ]);
    return { taskCount: Number(taskRow[0]?.value ?? 0), activeTokenCount: Number(tokenRow[0]?.value ?? 0) };
  }

  private async toAgentDto(agent: AgentRow): Promise<AgentDto> {
    const counts = await this.counts(agent.id);
    return {
      id: agent.id,
      name: agent.name,
      taskCount: counts.taskCount,
      activeTokenCount: counts.activeTokenCount,
      canDelete: counts.taskCount === 0 && counts.activeTokenCount === 0,
      createdAt: agent.createdAt.toISOString(),
      updatedAt: agent.updatedAt.toISOString(),
    };
  }

  private requireUserId(actor: Actor): string {
    this.policy.requireUser(actor);
    if (actor.kind !== 'user') throw forbidden('USER_ONLY', 'Справочник агентов доступен только пользователю');
    return actor.userId;
  }

  async listAgents(actor: Actor): Promise<AgentDto[]> {
    const ownerUserId = this.requireUserId(actor);
    const rows = await this.db
      .select()
      .from(agents)
      .where(eq(agents.ownerUserId, ownerUserId))
      .orderBy(asc(agents.createdAt), asc(agents.id));
    const result: AgentDto[] = [];
    for (const row of rows) result.push(await this.toAgentDto(row));
    return result;
  }

  private async findOwnedAgent(agentId: string, ownerUserId: string): Promise<AgentRow> {
    const [agent] = await this.db
      .select()
      .from(agents)
      .where(and(eq(agents.id, agentId), eq(agents.ownerUserId, ownerUserId)))
      .limit(1);
    if (!agent) throw notFound('AGENT_NOT_FOUND', 'Агент не найден');
    return agent;
  }

  async createAgent(actor: Actor, rawName: string): Promise<AgentDto> {
    const ownerUserId = this.requireUserId(actor);
    const name = requireText(rawName, 'name', 'Имя агента обязательно');
    const now = new Date();
    const [created] = await this.db
      .insert(agents)
      .values({ ownerUserId, name, createdAt: now, updatedAt: now })
      .returning();
    return this.toAgentDto(created);
  }

  async renameAgent(actor: Actor, agentId: string, rawName: string): Promise<AgentDto> {
    const ownerUserId = this.requireUserId(actor);
    const agent = await this.findOwnedAgent(agentId, ownerUserId);
    const name = requireText(rawName, 'name', 'Имя агента обязательно');
    const [updated] = await this.db
      .update(agents)
      .set({ name, updatedAt: new Date() })
      .where(eq(agents.id, agent.id))
      .returning();
    return this.toAgentDto(updated);
  }

  async deleteAgent(actor: Actor, agentId: string): Promise<void> {
    const ownerUserId = this.requireUserId(actor);
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [agent] = await tx
        .select()
        .from(agents)
        .where(and(eq(agents.id, agentId), eq(agents.ownerUserId, ownerUserId)))
        .limit(1)
        .for('update');
      if (!agent) throw notFound('AGENT_NOT_FOUND', 'Агент не найден');
      const [taskRow] = await tx.select({ value: count() }).from(tasks).where(eq(tasks.assigneeAgentId, agentId));
      if (Number(taskRow?.value ?? 0) > 0) {
        throw conflict('AGENT_HAS_TASKS', 'Нельзя удалить агента, на которого назначены задачи');
      }
      const [tokenRow] = await tx
        .select({ value: count() })
        .from(agentTokens)
        .where(and(eq(agentTokens.agentId, agentId), isNull(agentTokens.revokedAt)));
      if (Number(tokenRow?.value ?? 0) > 0) {
        throw conflict('AGENT_HAS_ACTIVE_TOKENS', 'Сначала отзовите все действующие токены агента');
      }
      await tx.delete(agents).where(eq(agents.id, agentId));
    });
  }

  private async loadTokenDto(conn: DbConn, tokenId: string): Promise<AgentTokenDto> {
    const [row] = await conn
      .select({ token: agentTokens, agentName: agents.name })
      .from(agentTokens)
      .innerJoin(agents, eq(agents.id, agentTokens.agentId))
      .where(eq(agentTokens.id, tokenId))
      .limit(1);
    if (!row) throw notFound('AGENT_TOKEN_NOT_FOUND', 'Токен не найден');
    const projectRows = await conn
      .select({ id: projects.id, name: projects.name, isClosed: projects.isClosed })
      .from(agentTokenProjects)
      .innerJoin(projects, eq(projects.id, agentTokenProjects.projectId))
      .where(eq(agentTokenProjects.tokenId, tokenId))
      .orderBy(asc(projects.name));
    return {
      id: row.token.id,
      agentId: row.token.agentId,
      agentName: row.agentName,
      title: row.token.title,
      projectIds: projectRows.map((project) => project.id),
      projects: projectRows,
      hasExtraPermission: row.token.hasExtraPermission,
      isRevoked: row.token.revokedAt !== null,
      revokedAt: row.token.revokedAt ? row.token.revokedAt.toISOString() : null,
      createdAt: row.token.createdAt.toISOString(),
    };
  }

  async listTokens(actor: Actor): Promise<AgentTokenDto[]> {
    const ownerUserId = this.requireUserId(actor);
    const rows = await this.db
      .select({ id: agentTokens.id })
      .from(agentTokens)
      .where(eq(agentTokens.ownerUserId, ownerUserId))
      .orderBy(desc(agentTokens.createdAt), desc(agentTokens.id));
    const result: AgentTokenDto[] = [];
    for (const row of rows) result.push(await this.loadTokenDto(this.db, row.id));
    return result;
  }

  async issueToken(
    actor: Actor,
    dto: { title: string; agentId: string; projectIds: string[]; hasExtraPermission: boolean },
  ): Promise<IssuedAgentTokenDto> {
    const ownerUserId = this.requireUserId(actor);
    const title = requireText(dto.title, 'title', 'Название токена обязательно');
    const agent = await this.findOwnedAgent(dto.agentId, ownerUserId);
    const projectIds = [...new Set(dto.projectIds)];
    if (projectIds.length === 0) {
      throw badRequest('VALIDATION_ERROR', 'Выберите хотя бы один проект', [
        { field: 'projectIds', message: 'Выберите проект' },
      ]);
    }
    const memberRows = await this.db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(and(eq(projectMembers.userId, ownerUserId), inArray(projectMembers.projectId, projectIds)));
    if (memberRows.length !== projectIds.length) {
      throw forbidden('PROJECT_ACCESS_DENIED', 'В токен можно включить только проекты, где вы являетесь участником или владельцем');
    }

    const rawToken = `agt_${randomToken(32)}`;
    const now = new Date();
    const tokenId = await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [created] = await tx
        .insert(agentTokens)
        .values({
          ownerUserId,
          agentId: agent.id,
          title,
          tokenHash: sha256Hex(rawToken),
          hasExtraPermission: dto.hasExtraPermission,
          createdAt: now,
        })
        .returning({ id: agentTokens.id });
      await tx.insert(agentTokenProjects).values(projectIds.map((projectId) => ({ tokenId: created.id, projectId })));
      return created.id;
    });

    const dtoOut = await this.loadTokenDto(this.db, tokenId);
    return { ...dtoOut, token: rawToken };
  }

  async revokeToken(actor: Actor, tokenId: string): Promise<AgentTokenDto> {
    const ownerUserId = this.requireUserId(actor);
    await this.db.transaction(async (rawTx) => {
      const tx = rawTx as unknown as DbConn;
      const [token] = await tx
        .select()
        .from(agentTokens)
        .where(and(eq(agentTokens.id, tokenId), eq(agentTokens.ownerUserId, ownerUserId)))
        .limit(1)
        .for('update');
      if (!token) throw notFound('AGENT_TOKEN_NOT_FOUND', 'Токен не найден');
      if (!token.revokedAt) {
        await tx.update(agentTokens).set({ revokedAt: new Date() }).where(eq(agentTokens.id, tokenId));
      }
    });
    return this.loadTokenDto(this.db, tokenId);
  }
}
