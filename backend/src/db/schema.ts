import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow();

export const invitationStatusEnum = pgEnum('invitation_status', ['pending', 'accepted', 'declined']);
export const systemKeyEnum = pgEnum('status_system_key', ['new', 'done']);
export const boardFilterEnum = pgEnum('board_filter_type', ['all', 'epic', 'sprint']);
export const sprintStatusEnum = pgEnum('sprint_status', ['planned', 'active', 'completed']);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    email: varchar('email', { length: 320 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_lower_uq').on(sql`lower(${t.email})`),
    check('users_email_lower_chk', sql`${t.email} = lower(${t.email})`),
  ],
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('email_verification_tokens_hash_uq').on(t.tokenHash),
    index('email_verification_tokens_user_idx').on(t.userId),
  ],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('password_reset_tokens_hash_uq').on(t.tokenHash),
    index('password_reset_tokens_user_idx').on(t.userId),
  ],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [index('auth_sessions_user_idx').on(t.userId)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => authSessions.id, { onDelete: 'cascade' }),
    parentTokenId: uuid('parent_token_id').references((): AnyPgColumn => refreshTokens.id, {
      onDelete: 'set null',
    }),
    tokenHash: text('token_hash').notNull(),
    createdAt: createdAt(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    uniqueIndex('refresh_tokens_hash_uq').on(t.tokenHash),
    index('refresh_tokens_session_idx').on(t.sessionId),
  ],
);

export const agents = pgTable(
  'agents',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('agents_owner_idx').on(t.ownerUserId)],
);

export const agentTokens = pgTable(
  'agent_tokens',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 160 }).notNull(),
    tokenHash: text('token_hash').notNull(),
    hasExtraPermission: boolean('has_extra_permission').notNull().default(false),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('agent_tokens_hash_uq').on(t.tokenHash),
    index('agent_tokens_owner_idx').on(t.ownerUserId),
    index('agent_tokens_agent_idx').on(t.agentId),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'no action' }),
    name: varchar('name', { length: 200 }).notNull(),
    description: text('description'),
    isClosed: boolean('is_closed').notNull().default(false),
    closedAt: timestamp('closed_at', { withTimezone: true, mode: 'date' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('projects_owner_idx').on(t.ownerUserId), check('projects_closed_chk', sql`(${t.isClosed} = false) or (${t.closedAt} is not null)`)],
);

export const agentTokenProjects = pgTable(
  'agent_token_projects',
  {
    tokenId: uuid('token_id')
      .notNull()
      .references(() => agentTokens.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.tokenId, t.projectId] }),
    index('agent_token_projects_project_idx').on(t.projectId),
  ],
);

export const projectMembers = pgTable(
  'project_members',
  {
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index('project_members_user_idx').on(t.userId),
  ],
);

export const projectInvitations = pgTable(
  'project_invitations',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    invitedUserId: uuid('invited_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: invitationStatusEnum('status').notNull().default('pending'),
    createdAt: createdAt(),
    respondedAt: timestamp('responded_at', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    uniqueIndex('project_invitations_pending_uq')
      .on(t.projectId, t.invitedUserId)
      .where(sql`status = 'pending'`),
    index('project_invitations_invited_idx').on(t.invitedUserId),
    index('project_invitations_project_idx').on(t.projectId),
  ],
);

export const epics = pgTable(
  'epics',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 300 }).notNull(),
    description: text('description'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('epics_project_idx').on(t.projectId)],
);

export const sprints = pgTable(
  'sprints',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(),
    status: sprintStatusEnum('status').notNull().default('planned'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('sprints_project_idx').on(t.projectId),
    uniqueIndex('sprints_one_active_per_project_uq')
      .on(t.projectId)
      .where(sql`status = 'active'`),
    check('sprints_dates_chk', sql`${t.endDate} >= ${t.startDate}`),
  ],
);

export const stories = pgTable(
  'stories',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    epicId: uuid('epic_id')
      .notNull()
      .references(() => epics.id, { onDelete: 'cascade' }),
    sprintId: uuid('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 300 }).notNull(),
    description: text('description'),
    storyPoints: integer('story_points'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('stories_epic_idx').on(t.epicId),
    index('stories_sprint_idx').on(t.sprintId),
    check(
      'stories_story_points_chk',
      sql`${t.storyPoints} is null or ${t.storyPoints} in (1, 2, 3, 5, 8, 13, 21)`,
    ),
  ],
);

export const projectStatuses = pgTable(
  'project_statuses',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    systemKey: systemKeyEnum('system_key'),
    position: integer('position').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('project_statuses_project_idx').on(t.projectId),
    uniqueIndex('project_statuses_name_lower_uq').on(t.projectId, sql`lower(${t.name})`),
    uniqueIndex('project_statuses_system_key_uq')
      .on(t.projectId, t.systemKey)
      .where(sql`system_key is not null`),
    check('project_statuses_name_chk', sql`length(btrim(${t.name})) > 0`),
  ],
);

export const boards = pgTable(
  'boards',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
    filterType: boardFilterEnum('filter_type').notNull().default('all'),
    filterEpicId: uuid('filter_epic_id').references(() => epics.id, { onDelete: 'set null' }),
    filterSprintId: uuid('filter_sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('boards_project_idx').on(t.projectId),
    check(
      'boards_filter_chk',
      sql`(${t.filterType} = 'all' and ${t.filterEpicId} is null and ${t.filterSprintId} is null) or (${t.filterType} = 'epic' and ${t.filterEpicId} is not null and ${t.filterSprintId} is null) or (${t.filterType} = 'sprint' and ${t.filterSprintId} is not null and ${t.filterEpicId} is null)`,
    ),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    // Прямое удаление статуса с задачами блокирует BoardsService. CASCADE здесь позволяет
    // при удалении всего проекта убрать его задачи и статусы одним запросом.
    statusId: uuid('status_id')
      .notNull()
      .references(() => projectStatuses.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 300 }).notNull(),
    description: text('description'),
    assigneeUserId: uuid('assignee_user_id').references(() => users.id, { onDelete: 'set null' }),
    assigneeAgentId: uuid('assignee_agent_id').references(() => agents.id, { onDelete: 'no action' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('tasks_story_idx').on(t.storyId),
    index('tasks_status_idx').on(t.statusId),
    index('tasks_assignee_user_idx').on(t.assigneeUserId),
    index('tasks_assignee_agent_idx').on(t.assigneeAgentId),
    check(
      'tasks_single_assignee_chk',
      sql`not (${t.assigneeUserId} is not null and ${t.assigneeAgentId} is not null)`,
    ),
  ],
);

export const taskDependencies = pgTable(
  'task_dependencies',
  {
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    predecessorTaskId: uuid('predecessor_task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.predecessorTaskId] }),
    index('task_dependencies_pred_idx').on(t.predecessorTaskId),
    check('task_dependencies_not_self_chk', sql`${t.taskId} <> ${t.predecessorTaskId}`),
  ],
);

export const storyDependencies = pgTable(
  'story_dependencies',
  {
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    predecessorStoryId: uuid('predecessor_story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.storyId, t.predecessorStoryId] }),
    index('story_dependencies_pred_idx').on(t.predecessorStoryId),
    check('story_dependencies_not_self_chk', sql`${t.storyId} <> ${t.predecessorStoryId}`),
  ],
);

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().default(sql`uuidv7()`),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'cascade' }),
    authorAgentId: uuid('author_agent_id').references(() => agents.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('comments_task_idx').on(t.taskId),
    check(
      'comments_single_author_chk',
      sql`not (${t.authorUserId} is not null and ${t.authorAgentId} is not null)`,
    ),
  ],
);
