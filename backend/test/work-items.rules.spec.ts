import { describe, expect, it } from 'vitest';
import {
  areStorySprintDependentsSatisfied,
  canMoveTaskOutOfNew,
  isStorySprintDependencySatisfied,
  isTaskBlockedInNew,
  normalizeStoryPoints,
  planTakeTask,
  selectTakeStatus,
  wouldCreateCycle,
  type StatusLike,
} from '../src/work-items/work-items.rules.js';

const statuses: StatusLike[] = [
  { id: 'new', name: 'Новая', systemKey: 'new' },
  { id: 'progress', name: 'В работе', systemKey: null },
  { id: 'review', name: 'На проверке', systemKey: null },
  { id: 'done', name: 'Выполнена', systemKey: 'done' },
];

describe('dependency graph rules', () => {
  it('detects a direct and a transitive cycle', () => {
    // a зависит от b, b зависит от c
    const edges = new Map<string, string[]>([
      ['a', ['b']],
      ['b', ['c']],
    ]);
    expect(wouldCreateCycle(edges, 'c', 'a')).toBe(true); // c -> a замыкает цикл a -> b -> c -> a
    expect(wouldCreateCycle(edges, 'a', 'a')).toBe(true);
  });

  it('accepts a new edge that does not close a cycle', () => {
    const edges = new Map<string, string[]>([
      ['a', ['b']],
      ['b', ['c']],
    ]);
    expect(wouldCreateCycle(edges, 'a', 'c')).toBe(false); // дублирующее направление, обратного пути нет
    expect(wouldCreateCycle(edges, 'd', 'a')).toBe(false);
  });

  it('handles graphs with shared predecessors without infinite loops', () => {
    const edges = new Map<string, string[]>([
      ['a', ['b', 'c']],
      ['b', ['d']],
      ['c', ['d']],
      ['d', []],
    ]);
    expect(wouldCreateCycle(edges, 'd', 'a')).toBe(true);
    expect(wouldCreateCycle(edges, 'b', 'c')).toBe(false);
  });
});

describe('task status dependency rules', () => {
  it('does not let a dependent task leave New while a predecessor is not done', () => {
    expect(canMoveTaskOutOfNew('new', 'progress', 'new', ['pred-1'])).toBe(false);
    expect(canMoveTaskOutOfNew('new', 'progress', 'new', [])).toBe(true);
  });

  it('allows a blocked task to stay in New and allows tasks outside New to move', () => {
    expect(canMoveTaskOutOfNew('new', 'new', 'new', ['pred-1'])).toBe(true);
    expect(canMoveTaskOutOfNew(null, 'done', 'progress', ['pred-1'])).toBe(true);
  });

  it('marks only New tasks with incomplete predecessors as blocked', () => {
    expect(isTaskBlockedInNew('new', ['done', null])).toBe(true);
    expect(isTaskBlockedInNew('new', ['done', 'done'])).toBe(false);
    expect(isTaskBlockedInNew(null, [null])).toBe(false);
  });
});

describe('story points normalization', () => {
  it('accepts Fibonacci values and null', () => {
    expect(normalizeStoryPoints(null)).toEqual({ ok: true, value: null });
    for (const value of [1, 2, 3, 5, 8, 13, 21]) {
      expect(normalizeStoryPoints(value)).toEqual({ ok: true, value });
    }
  });

  it('rejects values outside the Fibonacci series', () => {
    for (const value of [0, 4, 6, 22, -1, 1.5, '5', undefined]) {
      expect(normalizeStoryPoints(value).ok).toBe(false);
    }
  });
});

describe('story sprint dependency rules', () => {
  it('accepts a predecessor in the same sprint', () => {
    expect(isStorySprintDependencySatisfied('s1', [{ sprintId: 's1', sprintStatus: 'planned' }])).toBe(true);
  });

  it('accepts a predecessor in a completed sprint of the project', () => {
    expect(isStorySprintDependencySatisfied('s2', [{ sprintId: 's1', sprintStatus: 'completed' }])).toBe(true);
  });

  it('rejects a predecessor in backlog, another planned or another active sprint', () => {
    expect(isStorySprintDependencySatisfied('s2', [{ sprintId: null, sprintStatus: null }])).toBe(false);
    expect(isStorySprintDependencySatisfied('s2', [{ sprintId: 's1', sprintStatus: 'planned' }])).toBe(false);
    expect(isStorySprintDependencySatisfied('s2', [{ sprintId: 's1', sprintStatus: 'active' }])).toBe(false);
  });

  it('requires every predecessor to satisfy the rule', () => {
    expect(
      isStorySprintDependencySatisfied('s2', [
        { sprintId: 's2', sprintStatus: 'active' },
        { sprintId: 'old', sprintStatus: 'completed' },
      ]),
    ).toBe(true);
    expect(
      isStorySprintDependencySatisfied('s2', [
        { sprintId: 's2', sprintStatus: 'active' },
        { sprintId: null, sprintStatus: null },
      ]),
    ).toBe(false);
  });

  it('blocks removing or moving a predecessor while a dependent story is in a non-completed sprint', () => {
    expect(areStorySprintDependentsSatisfied(null, [{ sprintId: 's1', sprintStatus: 'active' }])).toBe(false);
    expect(areStorySprintDependentsSatisfied({ id: 's2', status: 'planned' }, [{ sprintId: 's1', sprintStatus: 'active' }])).toBe(false);
    expect(areStorySprintDependentsSatisfied({ id: 's1', status: 'active' }, [{ sprintId: 's1', sprintStatus: 'active' }])).toBe(true);
    expect(areStorySprintDependentsSatisfied({ id: 's2', status: 'planned' }, [{ sprintId: 's1', sprintStatus: 'completed' }])).toBe(true);
    expect(areStorySprintDependentsSatisfied(null, [{ sprintId: null, sprintStatus: null }])).toBe(true);
  });
});

describe('selectTakeStatus: В работе lookup and explicit fallback', () => {
  it('finds the current "В работе" name case-insensitively and with surrounding spaces', () => {
    const choice = selectTakeStatus(
      [
        { id: 'new', name: 'Новая', systemKey: 'new' },
        { id: 'work', name: '  в РАБОТЕ ', systemKey: null },
        { id: 'done', name: 'Выполнена', systemKey: 'done' },
      ],
      'review',
    );
    expect(choice.ok).toBe(true);
    if (choice.ok) expect(choice.status.id).toBe('work');
  });

  it('requires explicit status when "В работе" is absent', () => {
    const custom = statuses.filter((status) => status.id !== 'progress');
    const choice = selectTakeStatus(custom);
    expect(choice).toMatchObject({ ok: false, code: 'STATUS_REQUIRED' });
  });

  it('accepts a valid explicit non-system status when "В работе" is absent', () => {
    const custom = statuses.filter((status) => status.id !== 'progress');
    const choice = selectTakeStatus(custom, 'review');
    expect(choice.ok).toBe(true);
    if (choice.ok) expect(choice.status.id).toBe('review');
  });

  it('rejects New and Done as explicit take statuses', () => {
    const custom = statuses.filter((status) => status.id !== 'progress');
    expect(selectTakeStatus(custom, 'new')).toMatchObject({ ok: false, code: 'INVALID_TAKE_STATUS' });
    expect(selectTakeStatus(custom, 'done')).toMatchObject({ ok: false, code: 'INVALID_TAKE_STATUS' });
  });

  it('rejects an unknown explicit status', () => {
    const custom = statuses.filter((status) => status.id !== 'progress');
    expect(selectTakeStatus(custom, 'missing')).toMatchObject({ ok: false, code: 'STATUS_NOT_FOUND' });
  });
});

describe('planTakeTask: atomic take checks inside a locked transaction', () => {
  const target = statuses[1];
  const current = statuses[0];

  it('lets an agent take a free task', () => {
    expect(
      planTakeTask(
        {
          assigneeUserId: null,
          assigneeAgentId: null,
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds: [],
        },
        'agent-a',
      ),
    ).toEqual({ ok: true });
  });

  it('does not take a task assigned to a human or another agent', () => {
    expect(
      planTakeTask(
        {
          assigneeUserId: 'user-1',
          assigneeAgentId: null,
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds: [],
        },
        'agent-a',
      ),
    ).toMatchObject({ ok: false, code: 'TASK_ALREADY_TAKEN' });

    expect(
      planTakeTask(
        {
          assigneeUserId: null,
          assigneeAgentId: 'agent-b',
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds: [],
        },
        'agent-a',
      ),
    ).toMatchObject({ ok: false, code: 'TASK_ALREADY_TAKEN' });
  });

  it('allows an agent to take a task already assigned to itself (another token of the same agent)', () => {
    expect(
      planTakeTask(
        {
          assigneeUserId: null,
          assigneeAgentId: 'agent-a',
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds: [],
        },
        'agent-a',
      ),
    ).toEqual({ ok: true });
  });

  it('rejects a task blocked by incomplete dependencies while it is in New', () => {
    expect(
      planTakeTask(
        {
          assigneeUserId: null,
          assigneeAgentId: null,
          currentStatus: current,
          targetStatus: target,
          incompletePredecessorIds: ['pred-1'],
        },
        'agent-a',
      ),
    ).toMatchObject({ ok: false, code: 'DEPENDENCY_BLOCKED' });
  });

  it('does not apply the leaving-New dependency check to a task already outside New', () => {
    expect(
      planTakeTask(
        {
          assigneeUserId: null,
          assigneeAgentId: null,
          currentStatus: statuses[2],
          targetStatus: target,
          incompletePredecessorIds: ['pred-1'],
        },
        'agent-a',
      ),
    ).toEqual({ ok: true });
  });
});
