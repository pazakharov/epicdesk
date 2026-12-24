import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { normalizeEmail } from '../common/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../common/exceptions.js';
import type { Actor } from '../access/actor.js';
import { AccessPolicy, type ProjectAccess, type ProjectRow } from '../access/access-policy.service.js';
import { DB, type DbConn } from '../db/db.module.js';
import {
  agentTokenProjects,
  agentTokens,
  agents,
  epics,
  projectInvitations,
  projectMembers,
  projectStatuses,
  projects,
  stories,
  tasks,
  users,
} from '../db/schema.js';
import type {
  AssignableAgentDto,
  InvitationDto,
  IncomingInvitationDto,
  MemberDto,
  MembersResponseDto,
  MessageDto,
  ProjectDto,
} from '../common/models.dto.js';

interface ProjectStats {
  epicsCount: number;
  tasksCount: number;
  doneTasksCount: number;
  membersCount: number;
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

const DEFAULT_STATUSES: { name: string; systemKey: 'new' | 'done' | null; position: number }[] = [
  { name: 'Новая', systemKey: 'new', position: 0 },
  { name: 'В работе', systemKey: null, position: 1 },
  { name: 'На проверке', systemKey: null, position: 2 },
  { name: 'Выполнена', systemKey: 'done', position: 3 },
];

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  private async getStats(projectId: string): Promise<ProjectStats> {
    const [epicsRow, tasksRow, doneRow, membersRow] = await Promise.all([
      this.db.select({ value: count() }).from(epics).where(eq(epics.projectId, projectId)),
      this.db
        .select({ value: count() })
        .from(tasks)
        .innerJoin(stories, eq(stories.id, tasks.storyId))
        .innerJoin(epics, eq(epics.id, stories.epicId))
        .where(eq(epics.projectId, projectId)),
      this.db
        .select({ value: count() })
        .from(tasks)
        .innerJoin(stories, eq(stories.id, tasks.storyId))
        .innerJoin(epics, eq(epics.id, stories.epicId))
        .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
        .where(and(eq(epics.projectId, projectId), eq(projectStatuses.systemKey, 'done'))),
      this.db.select({ value: count() }).from(projectMembers).where(eq(projectMembers.projectId, projectId)),
    ]);
    return {
      epicsCount: Number(epicsRow[0]?.value ?? 0),
      tasksCount: Number(tasksRow[0]?.value ?? 0),
      doneTasksCount: Number(doneRow[0]?.value ?? 0),
      membersCount: Number(membersRow[0]?.value ?? 0),
    };
  }

  private async projectDto(project: ProjectRow, access: ProjectAccess): Promise<ProjectDto> {
    const stats = await this.getStats(project.id);
    const [owner] = await this.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, project.ownerUserId))
      .limit(1);
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      isClosed: project.isClosed,
      closedAt: iso(project.closedAt),
      ownerUserId: project.ownerUserId,
      ownerEmail: owner?.email ?? '',
      role: access.role,
      isOwner: access.isOwner,
      ...stats,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    };
  }

  async list(actor: Actor): Promise<ProjectDto[]> {
    const rows: { project: ProjectRow; access: ProjectAccess }[] = [];

    if (actor.kind === 'user') {
      const list = await this.db
        .select({ project: projects })
        .from(projects)
        .innerJoin(projectMembers, eq(projectMembers.projectId, projects.id))
        .where(eq(projectMembers.userId, actor.userId))
        .orderBy(desc(projects.createdAt));
      for (const { project } of list) {
        const access = await this.policy.findAccess(actor, project.id);
        if (access) rows.push({ project, access });
      }
    } else {
      for (const projectId of actor.projectIds) {
        const access = await this.policy.findAccess(actor, projectId);
        if (access) rows.push({ project: access.project, access });
      }
      rows.sort((a, b) => b.project.createdAt.getTime() - a.project.createdAt.getTime());
    }

    const result: ProjectDto[] = [];
    for (const { project, access } of rows) result.push(await this.projectDto(project, access));
    return result;
  }

  async get(actor: Actor, projectId: string): Promise<ProjectDto> {
    const access = await this.policy.assertRead(actor, projectId);
    return this.projectDto(access.project, access);
  }

  async create(
    actor: Actor,
    dto: { name: string; description?: string },
  ): Promise<ProjectDto> {
    this.policy.requireUser(actor);
    if (actor.kind !== 'user') throw forbidden('USER_ONLY', 'Создавать проекты может только пользователь');
    const name = dto.name.trim();
    if (!name) throw badRequest('VALIDATION_ERROR', 'Название проекта обязательно', [{ field: 'name', message: 'Введите название' }]);
    const description = dto.description?.trim() ? dto.description.trim() : null;
    const now = new Date();

    const project = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(projects)
        .values({ ownerUserId: actor.userId, name, description, createdAt: now, updatedAt: now })
        .returning();
      await tx.insert(projectMembers).values({ projectId: created.id, userId: actor.userId, joinedAt: now });
      await tx.insert(projectStatuses).values(
        DEFAULT_STATUSES.map((status) => ({
          projectId: created.id,
          name: status.name,
          systemKey: status.systemKey,
          position: status.position,
          createdAt: now,
          updatedAt: now,
        })),
      );
      return created;
    });

    const access: ProjectAccess = { project, role: 'owner', isOwner: true, readOnly: false };
    return this.projectDto(project, access);
  }

  async update(
    actor: Actor,
    projectId: string,
    dto: { name?: string; description?: string },
  ): Promise<ProjectDto> {
    const access = await this.policy.assertWrite(actor, projectId, 'manage_project');
    const updates: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) throw badRequest('VALIDATION_ERROR', 'Название проекта обязательно', [{ field: 'name', message: 'Введите название' }]);
      updates.name = name;
    }
    if (dto.description !== undefined) {
      updates.description = dto.description.trim() ? dto.description.trim() : null;
    }
    const [updated] = await this.db
      .update(projects)
      .set(updates)
      .where(eq(projects.id, projectId))
      .returning();
    const freshAccess = await this.policy.getAccess(actor, projectId);
    return this.projectDto(updated, freshAccess ?? access);
  }

  async close(actor: Actor, projectId: string): Promise<ProjectDto> {
    const access = await this.policy.assertOwner(actor, projectId);
    if (!access.project.isClosed) {
      const now = new Date();
      await this.db
        .update(projects)
        .set({ isClosed: true, closedAt: now, updatedAt: now })
        .where(eq(projects.id, projectId));
    }
    return this.get(actor, projectId);
  }

  async reopen(actor: Actor, projectId: string): Promise<ProjectDto> {
    const access = await this.policy.assertOwner(actor, projectId);
    if (access.project.isClosed) {
      await this.db
        .update(projects)
        .set({ isClosed: false, closedAt: null, updatedAt: new Date() })
        .where(eq(projects.id, projectId));
    }
    return this.get(actor, projectId);
  }

  async remove(actor: Actor, projectId: string): Promise<void> {
    const access = await this.policy.assertOwner(actor, projectId);
    if (!access.project.isClosed) {
      throw conflict('PROJECT_NOT_CLOSED', 'Удалить можно только закрытый проект');
    }
    await this.db.delete(projects).where(eq(projects.id, projectId));
  }

  async members(actor: Actor, projectId: string): Promise<MembersResponseDto> {
    const access = await this.policy.assertRead(actor, projectId);
    const rows = await this.db
      .select({ user: users, joinedAt: projectMembers.joinedAt })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(projectMembers.joinedAt));

    const members: MemberDto[] = rows
      .map(({ user, joinedAt }) => ({
        userId: user.id,
        email: user.email,
        role: user.id === access.project.ownerUserId ? 'owner' : 'member',
        joinedAt: joinedAt.toISOString(),
      }))
      .sort((a, b) => (a.role === b.role ? 0 : a.role === 'owner' ? -1 : 1));

    const invitations: InvitationDto[] =
      actor.kind === 'user' && access.isOwner ? await this.pendingInvitations(projectId) : [];

    return { members, invitations };
  }

  private async pendingInvitations(projectId: string): Promise<InvitationDto[]> {
    const inviter = alias(users, 'inviter');
    const invited = alias(users, 'invited');
    const rows = await this.db
      .select({
        invitation: projectInvitations,
        invitedEmail: invited.email,
        inviterEmail: inviter.email,
      })
      .from(projectInvitations)
      .innerJoin(invited, eq(invited.id, projectInvitations.invitedUserId))
      .innerJoin(inviter, eq(inviter.id, projectInvitations.invitedByUserId))
      .where(and(eq(projectInvitations.projectId, projectId), eq(projectInvitations.status, 'pending')))
      .orderBy(desc(projectInvitations.createdAt));
    return rows.map(({ invitation, invitedEmail, inviterEmail }) => ({
      id: invitation.id,
      projectId: invitation.projectId,
      invitedUserId: invitation.invitedUserId,
      invitedUserEmail: invitedEmail,
      invitedByUserId: invitation.invitedByUserId,
      invitedByEmail: inviterEmail,
      status: invitation.status,
      createdAt: invitation.createdAt.toISOString(),
      respondedAt: iso(invitation.respondedAt),
    }));
  }

  async invite(actor: Actor, projectId: string, rawEmail: string): Promise<InvitationDto> {
    const access = await this.policy.assertOwnerWritable(actor, projectId);
    if (actor.kind !== 'user') throw forbidden('USER_ONLY', 'Приглашения доступны только пользователю');
    const email = normalizeEmail(rawEmail);
    const [invited] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!invited) throw notFound('USER_NOT_FOUND', 'Пользователь с такой почтой не найден');

    const [membership] = await this.db
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, invited.id)))
      .limit(1);
    if (membership || invited.id === access.project.ownerUserId) {
      throw conflict('ALREADY_MEMBER', 'Пользователь уже является участником проекта');
    }
    const [pending] = await this.db
      .select({ id: projectInvitations.id })
      .from(projectInvitations)
      .where(
        and(
          eq(projectInvitations.projectId, projectId),
          eq(projectInvitations.invitedUserId, invited.id),
          eq(projectInvitations.status, 'pending'),
        ),
      )
      .limit(1);
    if (pending) throw conflict('INVITATION_PENDING', 'Приглашение этому пользователю уже отправлено');

    const now = new Date();
    try {
      const [created] = await this.db
        .insert(projectInvitations)
        .values({
          projectId,
          invitedUserId: invited.id,
          invitedByUserId: actor.userId,
          status: 'pending',
          createdAt: now,
        })
        .returning();
      return {
        id: created.id,
        projectId,
        invitedUserId: invited.id,
        invitedUserEmail: invited.email,
        invitedByUserId: actor.userId,
        invitedByEmail: actor.email,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
        respondedAt: null,
      };
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw conflict('INVITATION_PENDING', 'Приглашение этому пользователю уже отправлено');
      }
      throw error;
    }
  }

  async incomingInvitations(actor: Actor): Promise<IncomingInvitationDto[]> {
    this.policy.requireUser(actor);
    const inviter = alias(users, 'inviter');
    const rows = await this.db
      .select({
        id: projectInvitations.id,
        projectId: projects.id,
        projectName: projects.name,
        invitedByEmail: inviter.email,
        status: projectInvitations.status,
        createdAt: projectInvitations.createdAt,
      })
      .from(projectInvitations)
      .innerJoin(projects, eq(projects.id, projectInvitations.projectId))
      .innerJoin(inviter, eq(inviter.id, projectInvitations.invitedByUserId))
      .where(
        and(
          eq(projectInvitations.invitedUserId, actor.kind === 'user' ? actor.userId : ''),
          eq(projectInvitations.status, 'pending'),
        ),
      )
      .orderBy(desc(projectInvitations.createdAt));
    return rows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      projectName: row.projectName,
      invitedByEmail: row.invitedByEmail,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async respondInvitation(
    actor: Actor,
    invitationId: string,
    decision: 'accept' | 'decline',
  ): Promise<MessageDto> {
    this.policy.requireUser(actor);
    if (actor.kind !== 'user') throw forbidden('USER_ONLY', 'Приглашения доступны только пользователю');
    const userId = actor.userId;
    const now = new Date();
    const outcome = await this.db.transaction(async (tx) => {
      const [invitation] = await tx
        .select()
        .from(projectInvitations)
        .where(eq(projectInvitations.id, invitationId))
        .limit(1)
        .for('update');
      if (!invitation || invitation.invitedUserId !== userId) return 'not_found' as const;
      if (invitation.status !== 'pending') return 'answered' as const;

      if (decision === 'accept') {
        const [project] = await tx
          .select()
          .from(projects)
          .where(eq(projects.id, invitation.projectId))
          .limit(1);
        if (!project) return 'not_found' as const;
        if (project.isClosed) return 'closed' as const;
        await tx
          .insert(projectMembers)
          .values({ projectId: invitation.projectId, userId, joinedAt: now })
          .onConflictDoNothing();
      }
      await tx
        .update(projectInvitations)
        .set({ status: decision === 'accept' ? 'accepted' : 'declined', respondedAt: now })
        .where(eq(projectInvitations.id, invitation.id));
      return 'ok' as const;
    });

    if (outcome === 'not_found') throw notFound('INVITATION_NOT_FOUND', 'Приглашение не найдено');
    if (outcome === 'answered') throw conflict('INVITATION_ALREADY_ANSWERED', 'Приглашение уже обработано');
    if (outcome === 'closed') throw conflict('PROJECT_CLOSED', 'Проект закрыт, приглашение сейчас нельзя принять');
    return { message: decision === 'accept' ? 'Приглашение принято' : 'Приглашение отклонено' };
  }

  async removeMember(actor: Actor, projectId: string, userId: string): Promise<void> {
    const access = await this.policy.assertOwnerWritable(actor, projectId);
    if (userId === access.project.ownerUserId) {
      throw conflict('OWNER_CANNOT_BE_REMOVED', 'Нельзя исключить владельца проекта');
    }
    const deleted = await this.db
      .delete(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .returning({ userId: projectMembers.userId });
    if (deleted.length === 0) throw notFound('MEMBER_NOT_FOUND', 'Участник не найден');
  }

  async leave(actor: Actor, projectId: string): Promise<void> {
    this.policy.requireUser(actor);
    if (actor.kind !== 'user') throw forbidden('USER_ONLY', 'Выйти из проекта может только пользователь');
    const access = await this.policy.getAccess(actor, projectId);
    if (access.readOnly) throw conflict('PROJECT_CLOSED', 'Проект закрыт и доступен только для просмотра');
    if (access.isOwner) {
      throw conflict('OWNER_MUST_TRANSFER', 'Владелец может выйти из проекта только после передачи владения');
    }
    await this.db
      .delete(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actor.userId)));
  }

  async transferOwnership(actor: Actor, projectId: string, newOwnerUserId: string): Promise<ProjectDto> {
    const access = await this.policy.assertOwnerWritable(actor, projectId);
    if (newOwnerUserId === access.project.ownerUserId) {
      throw conflict('ALREADY_OWNER', 'Пользователь уже является владельцем проекта');
    }
    const [membership] = await this.db
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, newOwnerUserId)))
      .limit(1);
    if (!membership) throw conflict('NOT_A_MEMBER', 'Передать владение можно только участнику проекта');
    await this.db
      .update(projects)
      .set({ ownerUserId: newOwnerUserId, updatedAt: new Date() })
      .where(eq(projects.id, projectId));
    return this.get(actor, projectId);
  }

  async assignableAgents(actor: Actor, projectId: string): Promise<AssignableAgentDto[]> {
    await this.policy.assertRead(actor, projectId);
    const rows = await this.db
      .selectDistinct({ id: agents.id, name: agents.name, ownerUserId: agents.ownerUserId })
      .from(agentTokens)
      .innerJoin(agents, eq(agents.id, agentTokens.agentId))
      .innerJoin(agentTokenProjects, eq(agentTokenProjects.tokenId, agentTokens.id))
      .innerJoin(projectMembers, eq(projectMembers.userId, agentTokens.ownerUserId))
      .where(
        and(
          eq(agentTokenProjects.projectId, projectId),
          eq(projectMembers.projectId, projectId),
          isNull(agentTokens.revokedAt),
        ),
      )
      .orderBy(asc(agents.name));
    return rows;
  }
}
