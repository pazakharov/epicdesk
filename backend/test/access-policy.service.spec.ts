import { describe, expect, it } from 'vitest';
import { AccessPolicy } from '../src/access/access-policy.service.js';
import type { AgentActor, UserActor } from '../src/access/actor.js';
import { AppException } from '../src/common/exceptions.js';
import type { DbConn } from '../src/db/db.module.js';
import { projectMembers, projects } from '../src/db/schema.js';

type ProjectFixture = typeof projects.$inferSelect;

const baseProject: ProjectFixture = {
  id: 'project-1',
  ownerUserId: 'owner-1',
  name: 'Проект',
  description: null,
  isClosed: false,
  closedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

/**
 * AccessPolicy нужны только две цепочки select: одна для projects, другая для
 * project_members. Фейковая БД подставляет заранее заданные ответы на эти запросы.
 */
function policyWith(projectRows: ProjectFixture[], memberRows: { userId: string }[] = []) {
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => {
            if (table === projects) return projectRows;
            if (table === projectMembers) return memberRows;
            return [];
          },
        }),
      }),
    }),
  };
  return new AccessPolicy(db as unknown as DbConn);
}

async function expectAppError(promise: Promise<unknown>, code: string, status: number): Promise<void> {
  try {
    await promise;
    throw new Error(`Expected AppException ${code}`);
  } catch (error) {
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).code).toBe(code);
    expect((error as AppException).getStatus()).toBe(status);
  }
}

const owner: UserActor = { kind: 'user', userId: 'owner-1', email: 'owner@example.com' };
const member: UserActor = { kind: 'user', userId: 'member-1', email: 'member@example.com' };
const stranger: UserActor = { kind: 'user', userId: 'stranger-1', email: 'stranger@example.com' };

const agent = (overrides: Partial<AgentActor> = {}): AgentActor => ({
  kind: 'agent',
  agentId: 'agent-1',
  tokenId: 'token-1',
  ownerUserId: 'owner-1',
  extraPermission: false,
  projectIds: ['project-1'],
  ...overrides,
});

describe('AccessPolicy project membership', () => {
  it('gives the owner the owner role and full write access in an open project', async () => {
    const policy = policyWith([baseProject]);
    const access = await policy.assertWrite(owner, 'project-1', 'manage_project');
    expect(access).toMatchObject({ role: 'owner', isOwner: true, readOnly: false });

    const newer = await policy.assertOwner(owner, 'project-1');
    expect(newer.isOwner).toBe(true);
  });

  it('allows a member to edit content but not owner-only actions', async () => {
    const policy = policyWith([baseProject], [{ userId: 'member-1' }]);
    const access = await policy.assertWrite(member, 'project-1', 'update_content');
    expect(access).toMatchObject({ role: 'member', isOwner: false, readOnly: false });
    await expectAppError(policy.assertOwner(member, 'project-1'), 'OWNER_ONLY', 403);
  });

  it('returns 404 for a stranger and does not reveal the project', async () => {
    const policy = policyWith([baseProject]);
    await expectAppError(policy.assertRead(stranger, 'project-1'), 'PROJECT_NOT_FOUND', 404);
  });

  it('returns 404 when the project does not exist', async () => {
    const policy = policyWith([], []);
    await expectAppError(policy.assertRead(owner, 'missing'), 'PROJECT_NOT_FOUND', 404);
  });

  it('makes a closed project read-only for users and rejects content writes', async () => {
    const closed: ProjectFixture = {
      ...baseProject,
      isClosed: true,
      closedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    const policy = policyWith([closed], [{ userId: 'member-1' }]);
    const access = await policy.assertRead(member, 'project-1');
    expect(access.readOnly).toBe(true);
    await expectAppError(policy.assertWrite(member, 'project-1', 'update_content'), 'PROJECT_CLOSED', 409);
    // Владелец всё ещё может открыть заново/удалить закрытый проект.
    expect((await policy.assertOwner(owner, 'project-1')).readOnly).toBe(true);
    await expectAppError(policy.assertOwnerWritable(owner, 'project-1'), 'PROJECT_CLOSED', 409);
  });

  it('enforces project role in the access query even for user context', async () => {
    const policy = policyWith([], []);
    await expectAppError(policy.assertRead(owner, 'project-1'), 'PROJECT_NOT_FOUND', 404);
  });
});

describe('AccessPolicy agent tokens', () => {
  it('allows read and default actions in a token project while the token owner is a member and the project is open', async () => {
    const policy = policyWith([baseProject], [{ userId: 'owner-1' }]);
    const actor = agent();
    const read = await policy.assertRead(actor, 'project-1');
    expect(read).toMatchObject({ role: 'agent', isOwner: false, readOnly: false });
    await expect(policy.assertWrite(actor, 'project-1', 'set_status')).resolves.toBeTruthy();
    await expect(policy.assertWrite(actor, 'project-1', 'comment')).resolves.toBeTruthy();
  });

  it('denies a project that is not listed in the token, even if the owner is a member', async () => {
    const policy = policyWith([baseProject], [{ userId: 'owner-1' }]);
    await expectAppError(policy.assertRead(agent({ projectIds: [] }), 'project-1'), 'PROJECT_NOT_FOUND', 404);
  });

  it('denies a closed token project (tokens do not open closed projects)', async () => {
    const closed = { ...baseProject, isClosed: true, closedAt: new Date() };
    const policy = policyWith([closed], [{ userId: 'owner-1' }]);
    await expectAppError(policy.assertWrite(agent(), 'project-1', 'set_status'), 'PROJECT_NOT_FOUND', 404);
  });

  it('denies a token after its owner was excluded from the project', async () => {
    const projectOwnedByAnother = { ...baseProject, ownerUserId: 'owner-2' };
    const policy = policyWith([projectOwnedByAnother], []); // owner-1 больше не участник
    await expectAppError(policy.assertRead(agent(), 'project-1'), 'PROJECT_NOT_FOUND', 404);
  });

  it('keeps working for the project owner without a membership row (owner always has access)', async () => {
    const policy = policyWith([baseProject], []);
    await expect(policy.assertRead(agent(), 'project-1')).resolves.toMatchObject({ role: 'agent' });
  });

  it('requires extra permission for content, dependency and assignee changes', async () => {
    const policy = policyWith([baseProject], [{ userId: 'owner-1' }]);
    const actor = agent();
    await expectAppError(policy.assertWrite(actor, 'project-1', 'create_content'), 'EXTRA_PERMISSION_REQUIRED', 403);
    await expectAppError(policy.assertWrite(actor, 'project-1', 'update_content'), 'EXTRA_PERMISSION_REQUIRED', 403);
    await expectAppError(policy.assertWrite(actor, 'project-1', 'manage_dependencies'), 'EXTRA_PERMISSION_REQUIRED', 403);
    await expectAppError(policy.assertWrite(actor, 'project-1', 'set_assignee'), 'EXTRA_PERMISSION_REQUIRED', 403);

    const extra = agent({ extraPermission: true });
    await expect(policy.assertWrite(extra, 'project-1', 'create_content')).resolves.toBeTruthy();
    await expect(policy.assertWrite(extra, 'project-1', 'update_content')).resolves.toBeTruthy();
    await expect(policy.assertWrite(extra, 'project-1', 'manage_dependencies')).resolves.toBeTruthy();
    await expect(policy.assertWrite(extra, 'project-1', 'set_assignee')).resolves.toBeTruthy();
  });

  it('forbids delete, board, sprint, project and status management even with extra permission', async () => {
    const policy = policyWith([baseProject], [{ userId: 'owner-1' }]);
    const extra = agent({ extraPermission: true });
    await expectAppError(policy.assertWrite(extra, 'project-1', 'delete_content'), 'AGENT_FORBIDDEN', 403);
    await expectAppError(policy.assertWrite(extra, 'project-1', 'manage_boards'), 'AGENT_FORBIDDEN', 403);
    await expectAppError(policy.assertWrite(extra, 'project-1', 'manage_sprints'), 'AGENT_FORBIDDEN', 403);
    await expectAppError(policy.assertWrite(extra, 'project-1', 'manage_statuses'), 'AGENT_FORBIDDEN', 403);
    await expectAppError(policy.assertOwner(extra, 'project-1'), 'AGENT_FORBIDDEN', 403);
    await expectAppError(policy.assertWrite(extra, 'project-1', 'manage_project'), 'AGENT_FORBIDDEN', 403);
  });

  it('rejects agent tokens for UI-only actor checks', () => {
    const policy = policyWith([baseProject]);
    expect(() => policy.requireUser(agent())).toThrowError(AppException);
    expect(() => policy.requireAgent(owner)).toThrowError(AppException);
    expect(() => policy.requireUser(owner)).not.toThrow();
    expect(() => policy.requireAgent(agent())).not.toThrow();
  });
});
