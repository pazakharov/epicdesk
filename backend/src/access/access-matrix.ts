export type AgentAction =
  | 'read'
  | 'take_task'
  | 'set_status'
  | 'comment'
  | 'create_content'
  | 'update_content'
  | 'manage_dependencies'
  | 'set_assignee'
  | 'delete_content'
  | 'manage_boards'
  | 'manage_sprints'
  | 'manage_members'
  | 'manage_project'
  | 'manage_statuses';

const EXTRA_ONLY: ReadonlySet<AgentAction> = new Set<AgentAction>([
  'create_content',
  'update_content',
  'manage_dependencies',
  'set_assignee',
]);

const ALWAYS_FORBIDDEN: ReadonlySet<AgentAction> = new Set<AgentAction>([
  'delete_content',
  'manage_boards',
  'manage_sprints',
  'manage_members',
  'manage_project',
  'manage_statuses',
]);

/**
 * Чистая матрица разрешений для токенов агентов. И REST, и MCP опираются на неё
 * через AccessPolicy, поэтому транспорт не может расширить права агента.
 */
export function canAgentPerform(action: AgentAction, extraPermission: boolean): boolean {
  if (ALWAYS_FORBIDDEN.has(action)) return false;
  if (EXTRA_ONLY.has(action)) return extraPermission;
  return true;
}

/** Агент может перевести задачу в любой статус проекта, кроме системного статуса «Выполнена». */
export function canAgentSetStatus(targetSystemKey: string | null | undefined): boolean {
  return targetSystemKey !== 'done';
}
