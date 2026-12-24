import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { conflict, forbidden, notFound } from '../common/exceptions.js';
import { DB, type DbConn } from '../db/db.module.js';
import { projectMembers, projects } from '../db/schema.js';
import type { Actor } from './actor.js';
import { canAgentPerform, type AgentAction } from './access-matrix.js';

export type ProjectRow = typeof projects.$inferSelect;

export interface ProjectAccess {
  project: ProjectRow;
  role: 'owner' | 'member' | 'agent';
  isOwner: boolean;
  readOnly: boolean;
}

const EXTRA_ONLY = new Set<AgentAction>(['create_content', 'update_content', 'manage_dependencies', 'set_assignee']);

@Injectable()
export class AccessPolicy {
  constructor(@Inject(DB) private readonly db: DbConn) {}

  requireUser(actor: Actor): void {
    if (actor.kind !== 'user') {
      throw forbidden('USER_ONLY', 'Операция доступна только пользователю через веб-интерфейс');
    }
  }

  requireAgent(actor: Actor): void {
    if (actor.kind !== 'agent') {
      throw forbidden('AGENT_ONLY', 'Операция доступна только агенту с токеном agt_');
    }
  }

  /** Применяет чистую матрицу для агента. Действия пользователя проверяются по собственным правилам членства. */
  requireAction(actor: Actor, action: AgentAction): void {
    if (actor.kind === 'user') return;
    if (canAgentPerform(action, actor.extraPermission)) return;
    if (EXTRA_ONLY.has(action)) {
      throw forbidden(
        'EXTRA_PERMISSION_REQUIRED',
        'Для этого действия токену агента требуется дополнительное разрешение',
      );
    }
    throw forbidden('AGENT_FORBIDDEN', 'Это действие запрещено для агента');
  }

  async findAccess(actor: Actor, projectId: string): Promise<ProjectAccess | null> {
    if (actor.kind === 'agent' && !actor.projectIds.includes(projectId)) return null;

    const [project] = await this.db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!project) return null;

    if (actor.kind === 'user') {
      const isOwner = project.ownerUserId === actor.userId;
      if (!isOwner) {
        const [member] = await this.db
          .select({ userId: projectMembers.userId })
          .from(projectMembers)
          .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actor.userId)))
          .limit(1);
        if (!member) return null;
      }
      return { project, role: isOwner ? 'owner' : 'member', isOwner, readOnly: project.isClosed };
    }

    // Токен агента перестаёт работать, когда проект закрыт, даже если проект указан в токене.
    if (project.isClosed) return null;

    const ownerStillMember =
      project.ownerUserId === actor.ownerUserId ||
      Boolean(
        (
          await this.db
            .select({ userId: projectMembers.userId })
            .from(projectMembers)
            .where(
              and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actor.ownerUserId)),
            )
            .limit(1)
        )[0],
      );
    if (!ownerStillMember) return null;

    return { project, role: 'agent', isOwner: false, readOnly: false };
  }

  async getAccess(actor: Actor, projectId: string): Promise<ProjectAccess> {
    const access = await this.findAccess(actor, projectId);
    if (!access) throw notFound('PROJECT_NOT_FOUND', 'Проект не найден или недоступен');
    return access;
  }

  async assertRead(actor: Actor, projectId: string): Promise<ProjectAccess> {
    return this.getAccess(actor, projectId);
  }

  async assertWrite(
    actor: Actor,
    projectId: string,
    action: AgentAction = 'set_status',
  ): Promise<ProjectAccess> {
    this.requireAction(actor, action);
    const access = await this.getAccess(actor, projectId);
    if (access.readOnly) {
      throw conflict('PROJECT_CLOSED', 'Проект закрыт и доступен только для просмотра');
    }
    return access;
  }

  async assertOwner(actor: Actor, projectId: string): Promise<ProjectAccess> {
    this.requireAction(actor, 'manage_project');
    const access = await this.getAccess(actor, projectId);
    if (!access.isOwner) throw forbidden('OWNER_ONLY', 'Действие доступно только владельцу проекта');
    return access;
  }

  async assertOwnerWritable(actor: Actor, projectId: string): Promise<ProjectAccess> {
    const access = await this.assertOwner(actor, projectId);
    if (access.readOnly) {
      throw conflict('PROJECT_CLOSED', 'Проект закрыт и доступен только для просмотра');
    }
    return access;
  }

  assertNotReadOnly(access: ProjectAccess): void {
    if (access.readOnly) {
      throw conflict('PROJECT_CLOSED', 'Проект закрыт и доступен только для просмотра');
    }
  }
}
