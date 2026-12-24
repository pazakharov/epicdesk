import { describe, expect, it } from 'vitest';
import { canAgentPerform, canAgentSetStatus, type AgentAction } from '../src/access/access-matrix.js';

describe('agent permission matrix', () => {
  const alwaysAllowed: AgentAction[] = ['read', 'take_task', 'set_status', 'comment'];
  const extraOnly: AgentAction[] = ['create_content', 'update_content', 'manage_dependencies', 'set_assignee'];
  const alwaysForbidden: AgentAction[] = [
    'delete_content',
    'manage_boards',
    'manage_sprints',
    'manage_members',
    'manage_project',
    'manage_statuses',
  ];

  it.each(alwaysAllowed)('allows %s without extra permission', (action) => {
    expect(canAgentPerform(action, false)).toBe(true);
    expect(canAgentPerform(action, true)).toBe(true);
  });

  it.each(extraOnly)('requires extra permission for %s', (action) => {
    expect(canAgentPerform(action, false)).toBe(false);
    expect(canAgentPerform(action, true)).toBe(true);
  });

  it.each(alwaysForbidden)('never allows %s even with extra permission', (action) => {
    expect(canAgentPerform(action, false)).toBe(false);
    expect(canAgentPerform(action, true)).toBe(false);
  });

  it('forbids the system done status for an agent and allows other statuses', () => {
    expect(canAgentSetStatus('done')).toBe(false);
    expect(canAgentSetStatus('new')).toBe(true);
    expect(canAgentSetStatus(null)).toBe(true);
  });
});
