/** Чистые вспомогательные функции для правил зависимостей и статусов задач/историй. */

import { isStoryPointValue, STORY_POINT_VALUES } from '../common/story-points.js';

export type StoryPointsNormalization =
  | { ok: true; value: number | null }
  | { ok: false; message: string };

/** Story points могут быть пустыми (null) или одним из значений Фибоначчи. */
export function normalizeStoryPoints(value: unknown): StoryPointsNormalization {
  if (value === null) return { ok: true, value: null };
  if (isStoryPointValue(value)) return { ok: true, value };
  return { ok: false, message: `Допустимые значения story points: ${STORY_POINT_VALUES.join(', ')}` };
}

export function hasPath(edges: Map<string, string[]>, from: string, to: string): boolean {
  const visited = new Set<string>();
  const stack = [from];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (current === to) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of edges.get(current) ?? []) stack.push(next);
  }
  return false;
}

/**
 * Добавляет ребро зависимая -> предшественник. Создаёт цикл, когда предшественник
 * уже транзитивно зависит от зависимой задачи.
 */
export function wouldCreateCycle(
  edges: Map<string, string[]>,
  dependentId: string,
  predecessorId: string,
): boolean {
  if (dependentId === predecessorId) return true;
  return hasPath(edges, predecessorId, dependentId);
}

/**
 * Задача может покинуть системный статус «Новая», только когда все предшественники выполнены.
 */
export function canMoveTaskOutOfNew(
  currentSystemKey: string | null | undefined,
  targetStatusId: string,
  currentStatusId: string,
  incompletePredecessorIds: string[],
): boolean {
  if (currentSystemKey !== 'new') return true;
  if (targetStatusId === currentStatusId) return true;
  return incompletePredecessorIds.length === 0;
}

export function isTaskBlockedInNew(
  currentSystemKey: string | null | undefined,
  predecessorSystemKeys: (string | null | undefined)[],
): boolean {
  if (currentSystemKey !== 'new') return false;
  return predecessorSystemKeys.some((key) => key !== 'done');
}

/** Историю можно добавить в спринт, только когда все предшественники находятся в этом спринте или в завершённом. */
export function isStorySprintDependencySatisfied(
  targetSprintId: string,
  predecessors: { sprintId: string | null; sprintStatus: string | null }[],
): boolean {
  return predecessors.every(
    (pred) => pred.sprintId === targetSprintId || pred.sprintStatus === 'completed',
  );
}

/**
 * Перемещение или удаление истории-предшественника допустимо, только когда у каждой зависимой истории
 * в незавершённом спринте предшественник остаётся в том же или в завершённом спринте.
 */
export function areStorySprintDependentsSatisfied(
  predecessorSprint: { id: string; status: string } | null,
  dependents: { sprintId: string | null; sprintStatus: string | null }[],
): boolean {
  return dependents.every((dependent) => {
    if (!dependent.sprintId || dependent.sprintStatus === 'completed') return true;
    return dependent.sprintId === predecessorSprint?.id || predecessorSprint?.status === 'completed';
  });
}

export interface StatusLike {
  id: string;
  name: string;
  systemKey: string | null;
}

export type TakeStatusChoice =
  | { ok: true; status: StatusLike }
  | { ok: false; code: 'STATUS_REQUIRED' | 'STATUS_NOT_FOUND' | 'INVALID_TAKE_STATUS'; message: string };

/**
 * Правило статуса при взятии задачи агентом:
 * «В работе» ищется по текущему названию статуса проекта без учёта регистра.
 * Если такого статуса нет, агент должен передать явный статус, и это не может быть системный статус.
 */
export function selectTakeStatus(statuses: StatusLike[], requestedStatusId?: string): TakeStatusChoice {
  const working = statuses.find((status) => status.name.trim().toLowerCase() === 'в работе');
  if (working) return { ok: true, status: working };

  if (!requestedStatusId) {
    return {
      ok: false,
      code: 'STATUS_REQUIRED',
      message: 'В проекте нет статуса «В работе». При взятии задачи укажите допустимый статус явно',
    };
  }
  const target = statuses.find((status) => status.id === requestedStatusId);
  if (!target) {
    return { ok: false, code: 'STATUS_NOT_FOUND', message: 'Статус не найден в проекте' };
  }
  if (target.systemKey === 'new' || target.systemKey === 'done') {
    return {
      ok: false,
      code: 'INVALID_TAKE_STATUS',
      message: 'При взятии задачи нельзя выбрать системные статусы «Новая» или «Выполнена»',
    };
  }
  return { ok: true, status: target };
}

export interface TakePlanInput {
  assigneeUserId: string | null;
  assigneeAgentId: string | null;
  currentStatus: StatusLike | undefined;
  targetStatus: StatusLike;
  incompletePredecessorIds: string[];
}

export type TakePlan =
  | { ok: true }
  | { ok: false; code: 'TASK_ALREADY_TAKEN' | 'DEPENDENCY_BLOCKED'; message: string };

/**
 * Чистое решение о взятии задачи, применяемое внутри заблокированной транзакции. Оно покрывает
 * гонку двух агентов: кто первым заблокирует строку, тот обновит исполнителя, а
 * вторая транзакция увидит другого исполнителя и получит TASK_ALREADY_TAKEN.
 */
export function planTakeTask(input: TakePlanInput, agentId: string): TakePlan {
  if (input.assigneeUserId || (input.assigneeAgentId && input.assigneeAgentId !== agentId)) {
    return { ok: false, code: 'TASK_ALREADY_TAKEN', message: 'Задача уже назначена другому исполнителю' };
  }
  if (
    !canMoveTaskOutOfNew(
      input.currentStatus?.systemKey,
      input.targetStatus.id,
      input.currentStatus?.id ?? '',
      input.incompletePredecessorIds,
    )
  ) {
    return {
      ok: false,
      code: 'DEPENDENCY_BLOCKED',
      message: 'Задача не может быть взята, пока задачи-предшественники не выполнены',
    };
  }
  return { ok: true };
}
