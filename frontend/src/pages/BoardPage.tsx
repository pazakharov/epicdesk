import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Link, useParams } from 'react-router';
import type { ProjectStatusDto, TaskSummaryDto } from '../api/generated/api';
import { invalidateAllData } from '../api/cache';
import { useGetBoardQuery, useUpdateTaskMutation } from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ProjectNav } from '../components/ProjectNav';
import { countLabel, filterTypeLabel, sprintStatusLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';
import { useState } from 'react';

function KanbanCard({
  task,
  projectId,
  readOnly,
  dragDisabled,
}: {
  task: TaskSummaryDto;
  projectId: string;
  readOnly: boolean;
  dragDisabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled: readOnly || dragDisabled,
    data: { type: 'task', task },
  });
  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  return (
    <div ref={setNodeRef} style={style} className={`dnd-card ${isDragging ? 'is-dragging' : ''}`}>
      <div className={`card has-handle ${task.blocked ? 'is-blocked' : ''}`}>
        {!readOnly ? (
          <button
            type="button"
            className="drag-handle"
            aria-label={`Переместить задачу «${task.title}»`}
            title="Перетащите, чтобы сменить статус"
            disabled={dragDisabled}
            {...listeners}
            {...attributes}
          >
            ⋮⋮
          </button>
        ) : null}
        <Link className="card-link" to={`/projects/${projectId}/tasks/${task.id}`}>
          <strong>{task.title}</strong>
          {task.description ? <span className="card-desc">{task.description}</span> : null}
          <span className="meta">{task.assignee ? task.assignee.name : 'Нет исполнителя'}</span>
          {task.commentsCount > 0 ? (
            <span className="meta">
              {countLabel(task.commentsCount, 'комментарий', 'комментария', 'комментариев')}
            </span>
          ) : null}
          {task.blocked ? (
            <span className="meta card-blocker">Ждёт: {task.blockedBy.map((item) => item.title).join(', ')}</span>
          ) : null}
        </Link>
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  projectId,
  readOnly,
  dragDisabled,
}: {
  status: ProjectStatusDto;
  tasks: TaskSummaryDto[];
  projectId: string;
  readOnly: boolean;
  dragDisabled: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id, data: { type: 'column' } });
  return (
    <section
      ref={setNodeRef}
      className={`column ${isOver && !readOnly ? 'is-over' : ''}`}
      aria-label={`${status.name}, задач: ${tasks.length}`}
    >
      <header>
        <h2>{status.name}</h2>
        <span className="count">{tasks.length}</span>
      </header>
      {tasks.length === 0 ? (
        <p className="column-empty">Нет задач</p>
      ) : (
        tasks.map((task) => (
          <KanbanCard
            key={task.id}
            task={task}
            projectId={projectId}
            readOnly={readOnly}
            dragDisabled={dragDisabled}
          />
        ))
      )}
    </section>
  );
}

export function BoardPage() {
  const { projectId = '', boardId = '' } = useParams();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const boardQuery = useGetBoardQuery({ boardId }, { skip: !boardId });
  const [updateTask] = useUpdateTaskMutation();
  const [pendingMoves, setPendingMoves] = useState<Record<string, string>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const view = boardQuery.data;
  usePageTitle(view?.board.name ?? 'Доска');

  const handleDragEnd = (event: DragEndEvent) => {
    if (!view || view.project.isClosed) return;
    const taskId = String(event.active.id);
    const overId = event.over?.id ? String(event.over.id) : null;
    if (!overId) return;
    if (!view.statuses.some((status) => status.id === overId)) return;
    const task = view.tasks.find((item) => item.id === taskId);
    const currentStatusId = pendingMoves[taskId] ?? task?.statusId;
    if (!task || !currentStatusId || currentStatusId === overId) return;

    setPendingMoves((current) => ({ ...current, [taskId]: overId }));
    void (async () => {
      try {
        await updateTask({ taskId, updateTaskDto: { statusId: overId } }).unwrap();
        await invalidateAllData(dispatch);
      } catch (error) {
        toast.notify(getErrorMessage(error), 'error');
      } finally {
        setPendingMoves((current) => {
          const next = { ...current };
          delete next[taskId];
          return next;
        });
      }
    })();
  };

  if (boardQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Доска</h1>
        <div className="work">
          <div className="state-box" role="status">
            Загрузка доски…
          </div>
        </div>
      </main>
    );
  }

  if (boardQuery.isError || !view) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Доска</h1>
        <div className="work">
          <div className="state-box" role="alert">
            <h2>Доска недоступна</h2>
            <p>{getErrorMessage(boardQuery.error)}</p>
            <div className="actions">
              <Link className="quiet" to={projectId ? `/projects/${projectId}/boards` : '/projects'}>
                К списку досок
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const { board, project, statuses, tasks } = view;
  const readOnly = project.isClosed;
  const orderedStatuses = [...statuses].sort((a, b) => a.position - b.position);
  const dragDisabled = Object.keys(pendingMoves).length > 0;

  const filterDescription = (() => {
    if (board.filterType === 'epic') return `эпик «${board.filterEpicTitle ?? '-'}»`;
    if (board.filterType === 'sprint') {
      return `спринт «${board.filterSprintName ?? '-'}»${board.filterSprintStatus ? ` · ${sprintStatusLabel(board.filterSprintStatus).toLowerCase()}` : ''}`;
    }
    return filterTypeLabel(board.filterType);
  })();

  const displayTasks = tasks.map((task) => {
    const pendingStatusId = pendingMoves[task.id];
    return pendingStatusId && pendingStatusId !== task.statusId ? { ...task, statusId: pendingStatusId } : task;
  });

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">{board.name}</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>Фильтр: {filterDescription}</span>
      </div>
      <ProjectNav projectId={projectId || project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Перемещать карточки и менять задачи нельзя.</p>
        ) : null}
        <p className="note">
          {readOnly
            ? 'Откройте карточку задачи, чтобы посмотреть описание, исполнителя, зависимости и комментарии.'
            : 'Перетащите карточку за маркер ⋮⋮ в другую колонку, чтобы сменить статус. Запрещённые переходы сервер отклонит, и карточка вернётся на место. Откройте карточку, чтобы изменить исполнителя или оставить комментарий.'}
        </p>
        {orderedStatuses.length === 0 ? (
          <div className="state-box">
            <h2>У проекта нет статусов</h2>
            <p>Это неожиданное состояние. Откройте список досок и проверьте статусы проекта.</p>
          </div>
        ) : (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className="board">
              {orderedStatuses.map((status) => (
                <KanbanColumn
                  key={status.id}
                  status={status}
                  tasks={displayTasks.filter((task) => task.statusId === status.id)}
                  projectId={projectId || project.id}
                  readOnly={readOnly}
                  dragDisabled={dragDisabled}
                />
              ))}
            </div>
          </DndContext>
        )}
        <p>
          <Link to={`/projects/${projectId || project.id}/boards`}>К списку досок</Link>
        </p>
      </div>
    </main>
  );
}
