import { and, asc, count, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type {
  AssigneeDto,
  BlockedByDto,
  CommentDto,
  EpicNodeDto,
  ProjectTreeDto,
  StatusRefDto,
  StoryDependencyRefDto,
  StoryDto,
  TaskCardDto,
  TaskPredecessorDto,
  TaskSummaryDto,
} from '../common/models.dto.js';
import type { DbConn } from '../db/db.module.js';
import {
  agents,
  comments,
  epics,
  projectStatuses,
  sprints,
  stories,
  storyDependencies,
  taskDependencies,
  tasks,
  users,
} from '../db/schema.js';

export type TaskFilter =
  | { type: 'all' }
  | { type: 'epic'; epicId: string }
  | { type: 'sprint'; sprintId: string };

export function userDisplayName(email: string | null | undefined): string {
  if (!email) return 'Пользователь';
  const local = email.split('@')[0];
  return local || email;
}

export function makeAssignee(
  userId: string | null,
  userEmail: string | null | undefined,
  agentId: string | null,
  agentName: string | null | undefined,
): AssigneeDto | null {
  if (agentId) {
    return { type: 'agent', id: agentId, name: agentName ?? 'Агент', email: null };
  }
  if (userId) {
    return { type: 'user', id: userId, name: userDisplayName(userEmail), email: userEmail ?? null };
  }
  return null;
}

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export async function findTaskContext(db: DbConn, taskId: string) {
  const [row] = await db
    .select({ task: tasks, story: stories, epic: epics })
    .from(tasks)
    .innerJoin(stories, eq(stories.id, tasks.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .where(eq(tasks.id, taskId))
    .limit(1);
  return row ? { ...row, projectId: row.epic.projectId } : null;
}

export async function findStoryContext(db: DbConn, storyId: string) {
  const [row] = await db
    .select({ story: stories, epic: epics })
    .from(stories)
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .where(eq(stories.id, storyId))
    .limit(1);
  return row ? { ...row, projectId: row.epic.projectId } : null;
}

export async function findEpicContext(db: DbConn, epicId: string) {
  const [row] = await db.select().from(epics).where(eq(epics.id, epicId)).limit(1);
  return row ? { epic: row, projectId: row.projectId } : null;
}

export async function findCommentContext(db: DbConn, commentId: string) {
  const [row] = await db
    .select({ comment: comments, task: tasks, story: stories, epic: epics })
    .from(comments)
    .innerJoin(tasks, eq(tasks.id, comments.taskId))
    .innerJoin(stories, eq(stories.id, tasks.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .where(eq(comments.id, commentId))
    .limit(1);
  return row ? { ...row, projectId: row.epic.projectId } : null;
}

export async function loadTaskSummaries(
  db: DbConn,
  projectId: string,
  filter: TaskFilter = { type: 'all' },
): Promise<TaskSummaryDto[]> {
  const conditions = [eq(epics.projectId, projectId)];
  if (filter.type === 'epic') conditions.push(eq(stories.epicId, filter.epicId));
  if (filter.type === 'sprint') conditions.push(eq(stories.sprintId, filter.sprintId));

  const rows = await db
    .select({
      task: tasks,
      story: stories,
      epic: epics,
      status: projectStatuses,
      userEmail: users.email,
      agentName: agents.name,
    })
    .from(tasks)
    .innerJoin(stories, eq(stories.id, tasks.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
    .leftJoin(users, eq(users.id, tasks.assigneeUserId))
    .leftJoin(agents, eq(agents.id, tasks.assigneeAgentId))
    .where(and(...conditions))
    .orderBy(asc(projectStatuses.position), asc(tasks.createdAt), asc(tasks.id));

  const predStatus = alias(projectStatuses, 'pred_status');
  const predTask = alias(tasks, 'pred_task');
  const depRows = await db
    .select({
      taskId: taskDependencies.taskId,
      predId: predTask.id,
      predTitle: predTask.title,
      predStatusKey: predStatus.systemKey,
    })
    .from(taskDependencies)
    .innerJoin(predTask, eq(predTask.id, taskDependencies.predecessorTaskId))
    .innerJoin(stories, eq(stories.id, predTask.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .innerJoin(predStatus, eq(predStatus.id, predTask.statusId))
    .where(eq(epics.projectId, projectId));

  const depsByTask = new Map<string, { id: string; title: string; done: boolean }[]>();
  for (const dep of depRows) {
    const list = depsByTask.get(dep.taskId) ?? [];
    list.push({ id: dep.predId, title: dep.predTitle, done: dep.predStatusKey === 'done' });
    depsByTask.set(dep.taskId, list);
  }

  const commentRows = await db
    .select({ taskId: comments.taskId, value: count() })
    .from(comments)
    .innerJoin(tasks, eq(tasks.id, comments.taskId))
    .innerJoin(stories, eq(stories.id, tasks.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .where(eq(epics.projectId, projectId))
    .groupBy(comments.taskId);
  const commentsByTask = new Map(commentRows.map((item) => [item.taskId, Number(item.value)]));

  return rows.map(({ task, story, epic, status, userEmail, agentName }) => {
    const incomplete = (depsByTask.get(task.id) ?? []).filter((dep) => !dep.done);
    const blocked = status.systemKey === 'new' && incomplete.length > 0;
    const blockedBy: BlockedByDto[] = blocked ? incomplete.map((dep) => ({ id: dep.id, title: dep.title })) : [];
    return {
      id: task.id,
      projectId: epic.projectId,
      storyId: story.id,
      epicId: epic.id,
      title: task.title,
      description: task.description,
      statusId: status.id,
      statusName: status.name,
      statusSystemKey: status.systemKey,
      statusPosition: status.position,
      assignee: makeAssignee(task.assigneeUserId, userEmail, task.assigneeAgentId, agentName),
      blocked,
      blockedBy,
      commentsCount: commentsByTask.get(task.id) ?? 0,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    };
  });
}

export async function loadTaskCard(db: DbConn, taskId: string, actorId: { kind: 'user'; userId: string } | { kind: 'agent'; agentId: string }): Promise<TaskCardDto | null> {
  const [row] = await db
    .select({
      task: tasks,
      status: projectStatuses,
      story: stories,
      epic: epics,
      sprint: sprints,
      userEmail: users.email,
      agentName: agents.name,
    })
    .from(tasks)
    .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
    .innerJoin(stories, eq(stories.id, tasks.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .leftJoin(sprints, eq(sprints.id, stories.sprintId))
    .leftJoin(users, eq(users.id, tasks.assigneeUserId))
    .leftJoin(agents, eq(agents.id, tasks.assigneeAgentId))
    .where(eq(tasks.id, taskId))
    .limit(1);
  if (!row) return null;

  const projectId = row.epic.projectId;

  const predecessorRows = await db
    .select({
      pred: tasks,
      status: projectStatuses,
      userEmail: users.email,
      agentName: agents.name,
    })
    .from(taskDependencies)
    .innerJoin(tasks, eq(tasks.id, taskDependencies.predecessorTaskId))
    .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
    .leftJoin(users, eq(users.id, tasks.assigneeUserId))
    .leftJoin(agents, eq(agents.id, tasks.assigneeAgentId))
    .where(eq(taskDependencies.taskId, taskId))
    .orderBy(asc(tasks.createdAt));

  const dependentRows = await db
    .select({
      dep: tasks,
      status: projectStatuses,
      userEmail: users.email,
      agentName: agents.name,
    })
    .from(taskDependencies)
    .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
    .innerJoin(projectStatuses, eq(projectStatuses.id, tasks.statusId))
    .leftJoin(users, eq(users.id, tasks.assigneeUserId))
    .leftJoin(agents, eq(agents.id, tasks.assigneeAgentId))
    .where(eq(taskDependencies.predecessorTaskId, taskId))
    .orderBy(asc(tasks.createdAt));

  const toPredecessor = (item: {
    pred: typeof tasks.$inferSelect;
    status: typeof projectStatuses.$inferSelect;
    userEmail: string | null;
    agentName: string | null;
  }): TaskPredecessorDto => ({
    id: item.pred.id,
    title: item.pred.title,
    statusId: item.status.id,
    statusName: item.status.name,
    statusSystemKey: item.status.systemKey,
    assignee: makeAssignee(item.pred.assigneeUserId, item.userEmail, item.pred.assigneeAgentId, item.agentName),
  });

  const dependencies = predecessorRows.map(toPredecessor);
  const dependents = dependentRows.map((item) =>
    toPredecessor({ pred: item.dep, status: item.status, userEmail: item.userEmail, agentName: item.agentName }),
  );
  const blockedBy = row.status.systemKey === 'new' ? dependencies.filter((d) => d.statusSystemKey !== 'done') : [];
  const blocked = blockedBy.length > 0;

  const statuses: StatusRefDto[] = (
    await db
      .select()
      .from(projectStatuses)
      .where(eq(projectStatuses.projectId, projectId))
      .orderBy(asc(projectStatuses.position))
  ).map((status) => ({
    id: status.id,
    name: status.name,
    systemKey: status.systemKey,
    position: status.position,
  }));

  const commentRows = await db
    .select({ comment: comments, userEmail: users.email, agentName: agents.name })
    .from(comments)
    .leftJoin(users, eq(users.id, comments.authorUserId))
    .leftJoin(agents, eq(agents.id, comments.authorAgentId))
    .where(eq(comments.taskId, taskId))
    .orderBy(asc(comments.createdAt), asc(comments.id));

  const commentDtos: CommentDto[] = commentRows.map(({ comment, userEmail, agentName }) => {
    let author: CommentDto['author'];
    if (comment.authorUserId) {
      author = { type: 'user', id: comment.authorUserId, name: userDisplayName(userEmail) };
    } else if (comment.authorAgentId && agentName) {
      author = { type: 'agent', id: comment.authorAgentId, name: agentName };
    } else {
      author = { type: 'deleted', id: null, name: 'Удалённый агент' };
    }
    const isOwn =
      actorId.kind === 'user'
        ? Boolean(comment.authorUserId && comment.authorUserId === actorId.userId)
        : Boolean(comment.authorAgentId && comment.authorAgentId === actorId.agentId);
    return {
      id: comment.id,
      taskId: comment.taskId,
      body: comment.body,
      author,
      isOwn,
      createdAt: comment.createdAt.toISOString(),
      updatedAt: comment.updatedAt.toISOString(),
    };
  });

  return {
    id: row.task.id,
    projectId,
    title: row.task.title,
    description: row.task.description,
    statusId: row.status.id,
    statusName: row.status.name,
    statusSystemKey: row.status.systemKey,
    story: {
      id: row.story.id,
      title: row.story.title,
      epicId: row.epic.id,
      epicTitle: row.epic.title,
      sprintId: row.story.sprintId,
      sprintName: row.sprint?.name ?? null,
      sprintStatus: row.sprint?.status ?? null,
      storyPoints: row.story.storyPoints ?? null,
    },
    assignee: makeAssignee(row.task.assigneeUserId, row.userEmail, row.task.assigneeAgentId, row.agentName),
    statuses,
    dependencies,
    dependents,
    blocked,
    blockedBy,
    comments: commentDtos,
    isDone: row.status.systemKey === 'done',
    createdAt: row.task.createdAt.toISOString(),
    updatedAt: row.task.updatedAt.toISOString(),
  };
}

export async function loadProjectTree(db: DbConn, projectId: string): Promise<ProjectTreeDto> {
  const epicRows = await db
    .select()
    .from(epics)
    .where(eq(epics.projectId, projectId))
    .orderBy(asc(epics.createdAt), asc(epics.id));

  const storyRows = await db
    .select({ story: stories, sprint: sprints })
    .from(stories)
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .leftJoin(sprints, eq(sprints.id, stories.sprintId))
    .where(eq(epics.projectId, projectId))
    .orderBy(asc(stories.createdAt), asc(stories.id));

  const predStory = alias(stories, 'pred_story');
  const predSprint = alias(sprints, 'pred_sprint');
  const edgeRows = await db
    .select({
      storyId: storyDependencies.storyId,
      predId: predStory.id,
      predTitle: predStory.title,
      predSprintId: predStory.sprintId,
      predSprintStatus: predSprint.status,
    })
    .from(storyDependencies)
    .innerJoin(stories, eq(stories.id, storyDependencies.storyId))
    .innerJoin(epics, eq(epics.id, stories.epicId))
    .innerJoin(predStory, eq(predStory.id, storyDependencies.predecessorStoryId))
    .leftJoin(predSprint, eq(predSprint.id, predStory.sprintId))
    .where(eq(epics.projectId, projectId));

  const depsByStory = new Map<string, StoryDependencyRefDto[]>();
  for (const edge of edgeRows) {
    const list = depsByStory.get(edge.storyId) ?? [];
    list.push({
      id: edge.predId,
      title: edge.predTitle,
      sprintId: edge.predSprintId,
      sprintStatus: edge.predSprintStatus,
    });
    depsByStory.set(edge.storyId, list);
  }

  const allTasks = await loadTaskSummaries(db, projectId, { type: 'all' });
  const tasksByStory = new Map<string, TaskSummaryDto[]>();
  for (const task of allTasks) {
    const list = tasksByStory.get(task.storyId) ?? [];
    list.push(task);
    tasksByStory.set(task.storyId, list);
  }

  const storiesByEpic = new Map<string, StoryDto[]>();
  for (const { story, sprint } of storyRows) {
    const storyPoints = story.storyPoints ?? null;
    const storyDto: StoryDto = {
      id: story.id,
      epicId: story.epicId,
      projectId,
      sprintId: story.sprintId,
      sprint: sprint
        ? {
            id: sprint.id,
            name: sprint.name,
            status: sprint.status,
            startDate: sprint.startDate,
            endDate: sprint.endDate,
          }
        : null,
      title: story.title,
      description: story.description,
      storyPoints,
      dependencies: depsByStory.get(story.id) ?? [],
      tasks: tasksByStory.get(story.id) ?? [],
      createdAt: story.createdAt.toISOString(),
      updatedAt: story.updatedAt.toISOString(),
    };
    const list = storiesByEpic.get(story.epicId) ?? [];
    list.push(storyDto);
    storiesByEpic.set(story.epicId, list);
  }

  const epicNodes: EpicNodeDto[] = epicRows.map((epic) => ({
    id: epic.id,
    projectId: epic.projectId,
    title: epic.title,
    description: epic.description,
    createdAt: epic.createdAt.toISOString(),
    updatedAt: epic.updatedAt.toISOString(),
    stories: storiesByEpic.get(epic.id) ?? [],
  }));

  return { projectId, epics: epicNodes };
}
