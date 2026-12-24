import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useAddCommentMutation,
  useAddTaskDependencyMutation,
  useDeleteCommentMutation,
  useDeleteTaskMutation,
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useGetTaskQuery,
  useListAssignableAgentsQuery,
  useListProjectMembersQuery,
  useRemoveTaskDependencyMutation,
  useUpdateCommentMutation,
  useUpdateTaskMutation,
  type CommentDto,
  type TaskCardDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { applyServerFieldErrors } from '../lib/forms';
import { formatDateTime, sprintStatusLabel, storyPointsLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const taskEditSchema = z.object({
  title: z.string().trim().min(1, 'Введите название задачи').max(300, 'Не более 300 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
});
type TaskEditValues = z.infer<typeof taskEditSchema>;

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Введите текст комментария').max(5000, 'Не более 5000 символов'),
});
type CommentValues = z.infer<typeof commentSchema>;

function parseAssigneeValue(value: string): { assigneeUserId: string | null; assigneeAgentId: string | null } {
  if (value.startsWith('user:')) return { assigneeUserId: value.slice(5), assigneeAgentId: null };
  if (value.startsWith('agent:')) return { assigneeUserId: null, assigneeAgentId: value.slice(6) };
  return { assigneeUserId: null, assigneeAgentId: null };
}

function TaskEditModal({ task, onClose }: { task: TaskCardDto; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [updateTask, { isLoading }] = useUpdateTaskMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TaskEditValues>({
    resolver: zodResolver(taskEditSchema),
    defaultValues: { title: task.title, description: task.description ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await updateTask({ taskId: task.id, updateTaskDto: { title: values.title, description: values.description } }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Задача сохранена', 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['title', 'description'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title="Редактировать задачу" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Название
          <input autoFocus aria-invalid={Boolean(errors.title)} {...register('title')} />
          {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
        </label>
        <label>
          Описание
          <textarea aria-invalid={Boolean(errors.description)} {...register('description')} />
          {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Сохраняем…' : 'Сохранить'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CommentEditor({ comment, onClose }: { comment: CommentDto; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [updateComment, { isLoading }] = useUpdateCommentMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CommentValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: comment.body },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await updateComment({ commentId: comment.id, commentBodyDto: values }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Комментарий изменён', 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['body'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <form className="comment-edit" onSubmit={onSubmit} noValidate>
      {serverError ? (
        <p className="alert error" role="alert">
          {serverError}
        </p>
      ) : null}
      <label>
        Текст комментария
        <textarea autoFocus aria-invalid={Boolean(errors.body)} {...register('body')} />
        {errors.body ? <span className="field-error">{errors.body.message}</span> : null}
      </label>
      <div className="actions">
        <button type="submit" className="ts-button-save" disabled={isLoading}>
          {isLoading ? 'Сохраняем…' : 'Сохранить'}
        </button>
        <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
          Отмена
        </button>
      </div>
    </form>
  );
}

export function TaskPage() {
  const { projectId = '', taskId = '' } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();

  const taskQuery = useGetTaskQuery({ taskId }, { skip: !taskId });
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });
  const membersQuery = useListProjectMembersQuery({ projectId }, { skip: !projectId });
  const agentsQuery = useListAssignableAgentsQuery({ projectId }, { skip: !projectId });

  const [updateTask, { isLoading: isSaving }] = useUpdateTaskMutation();
  const [deleteTask, { isLoading: isDeletingTask }] = useDeleteTaskMutation();
  const [addComment, { isLoading: isAddingComment }] = useAddCommentMutation();
  const [deleteComment, { isLoading: isDeletingComment }] = useDeleteCommentMutation();
  const [addDependency, { isLoading: isAddingDependency }] = useAddTaskDependencyMutation();
  const [removeDependency] = useRemoveTaskDependencyMutation();

  const [actionError, setActionError] = useState<string | null>(null);
  const [dependencyError, setDependencyError] = useState<string | null>(null);
  const [newDependencyId, setNewDependencyId] = useState('');
  const [busyDependency, setBusyDependency] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteTaskOpen, setDeleteTaskOpen] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<CommentDto | null>(null);

  const task = taskQuery.data;
  const project = projectQuery.data;
  usePageTitle(task?.title ?? 'Задача');

  // Значения select выводятся из задачи на сервере плюс локальное переопределение, привязанное к сигнатуре.
  // Когда статус/исполнитель на сервере меняется (сохранение или другой пользователь), переопределение перестаёт применяться.
  const baseStatusId = task?.statusId ?? '';
  const baseAssigneeValue = task?.assignee ? `${task.assignee.type}:${task.assignee.id}` : '';
  const serverSignature = `${task?.id ?? ''}|${baseStatusId}|${baseAssigneeValue}`;
  const [selection, setSelection] = useState<{
    signature: string;
    statusId: string;
    assigneeValue: string;
  } | null>(null);
  const activeSelection = selection && selection.signature === serverSignature ? selection : null;
  const statusId = activeSelection ? activeSelection.statusId : baseStatusId;
  const assigneeValue = activeSelection ? activeSelection.assigneeValue : baseAssigneeValue;
  const setStatusId = (value: string) =>
    setSelection({ signature: serverSignature, statusId: value, assigneeValue });
  const setAssigneeValue = (value: string) =>
    setSelection({ signature: serverSignature, statusId, assigneeValue: value });

  const {
    register: registerComment,
    handleSubmit: handleCommentSubmit,
    reset: resetComment,
    setError: setCommentError,
    formState: { errors: commentErrors },
  } = useForm<CommentValues>({ resolver: zodResolver(commentSchema), defaultValues: { body: '' } });

  const onAddComment = handleCommentSubmit(async (values) => {
    if (!task) return;
    setActionError(null);
    try {
      await addComment({ taskId: task.id, commentBodyDto: values }).unwrap();
      await invalidateAllData(dispatch);
      resetComment();
      toast.notify('Комментарий добавлен', 'success');
    } catch (error) {
      if (!applyServerFieldErrors(error, setCommentError, ['body'])) setActionError(getErrorMessage(error));
    }
  });

  if (taskQuery.isLoading || projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Задача</h1>
        <div className="work">
          <div className="state-box" role="status">
            Загрузка задачи…
          </div>
        </div>
      </main>
    );
  }

  if (taskQuery.isError || !task) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Задача</h1>
        <div className="work">
          <div className="state-box" role="alert">
            <h2>Задача недоступна</h2>
            <p>{getErrorMessage(taskQuery.error)}</p>
            <div className="actions">
              <Link className="quiet" to={projectId ? `/projects/${projectId}` : '/projects'}>
                {projectId ? 'К проекту' : 'К списку проектов'}
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const readOnly = project?.isClosed ?? false;
  const members = membersQuery.data?.members ?? [];
  const agents = agentsQuery.data ?? [];

  const userOptions = members.map((member) => ({ value: `user:${member.userId}`, label: member.email }));
  if (task.assignee?.type === 'user' && !userOptions.some((item) => item.value === `user:${task.assignee?.id}`)) {
    userOptions.push({
      value: `user:${task.assignee.id}`,
      label: task.assignee.email ?? task.assignee.name,
    });
  }
  const agentOptions = agents.map((agent) => ({ value: `agent:${agent.id}`, label: `Агент: ${agent.name}` }));
  if (task.assignee?.type === 'agent' && !agentOptions.some((item) => item.value === `agent:${task.assignee?.id}`)) {
    agentOptions.push({ value: `agent:${task.assignee.id}`, label: `Агент: ${task.assignee.name}` });
  }

  const allTasks = (treeQuery.data?.epics ?? []).flatMap((epic) => epic.stories.flatMap((story) => story.tasks));
  const dependencyOptions = allTasks.filter(
    (item) =>
      item.id !== task.id &&
      !task.dependencies.some((dep) => dep.id === item.id) &&
      !task.dependents.some((dep) => dep.id === item.id),
  );

  const onSaveTask = async () => {
    setActionError(null);
    try {
      await updateTask({
        taskId: task.id,
        updateTaskDto: { statusId, ...parseAssigneeValue(assigneeValue) },
      }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Задача сохранена', 'success');
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const onConfirmDeleteTask = async () => {
    try {
      await deleteTask({ taskId: task.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Задача «${task.title}» удалена`, 'success');
      navigate(`/projects/${task.projectId}`);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const onConfirmDeleteComment = async () => {
    if (!deleteCommentTarget) return;
    try {
      await deleteComment({ commentId: deleteCommentTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Комментарий удалён', 'success');
      setDeleteCommentTarget(null);
      if (editingCommentId === deleteCommentTarget.id) setEditingCommentId(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const onAddDependency = async () => {
    if (!newDependencyId) return;
    setDependencyError(null);
    try {
      await addDependency({
        taskId: task.id,
        createTaskDependencyDto: { predecessorTaskId: newDependencyId },
      }).unwrap();
      await invalidateAllData(dispatch);
      setNewDependencyId('');
      toast.notify('Зависимость добавлена', 'success');
    } catch (error) {
      setDependencyError(getErrorMessage(error));
    }
  };

  const onRemoveDependency = async (predecessorTaskId: string, title: string) => {
    setDependencyError(null);
    setBusyDependency(predecessorTaskId);
    try {
      await removeDependency({ taskId: task.id, predecessorTaskId }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Зависимость от «${title}» удалена`, 'success');
    } catch (error) {
      setDependencyError(getErrorMessage(error));
    } finally {
      setBusyDependency(null);
    }
  };

  const backLink = `/projects/${task.projectId}`;

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">{task.title}</h1>
      <div className="scope">
        <span>{task.statusName}</span>
        <span>{task.assignee ? task.assignee.name : 'Нет исполнителя'}</span>
        {task.blocked ? <span>Блокер: {task.blockedBy.map((item) => item.title).join(', ')}</span> : null}
      </div>
      <nav className="tools" aria-label="Путь">
        <Link to={backLink}>{project?.name ?? 'Проект'}</Link>
        <Link to={`/projects/${task.projectId}/epics`}>Эпики</Link>
        <Link to={`/projects/${task.projectId}/tasks/${task.id}`} aria-current="page">
          Задача
        </Link>
      </nav>
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Менять задачу и комментарии нельзя.</p>
        ) : null}
        <p className="note">
          Задача не покидает «Новая», пока задачи-предшественники не выполнены. В статус «Выполнена» задачу переводит только
          пользователь.
        </p>

        <div className="split">
          <div className="panel">
            <div className="toolbar toolbar-between">
              <h2>Описание</h2>
              {!readOnly ? (
                <button type="button" className="quiet" onClick={() => setEditOpen(true)}>
                  Редактировать
                </button>
              ) : null}
            </div>
            {task.description ? <p className="comment-body">{task.description}</p> : <p className="note">Описание не заполнено.</p>}

            <h2>Комментарии</h2>
            {task.comments.length === 0 ? <p className="note">Комментариев пока нет.</p> : null}
            {task.comments.map((comment) => (
              <article className="comment" key={comment.id}>
                <p className="meta">
                  {comment.author.name} · {comment.isOwn ? 'свой комментарий' : 'чужой комментарий'} ·{' '}
                  {formatDateTime(comment.createdAt)}
                  {comment.updatedAt !== comment.createdAt ? ' · изменён' : ''}
                </p>
                {editingCommentId === comment.id ? (
                  <CommentEditor comment={comment} onClose={() => setEditingCommentId(null)} />
                ) : (
                  <>
                    <p className="comment-body">{comment.body}</p>
                    {comment.isOwn && !readOnly ? (
                      <div className="actions comment-actions">
                        <button type="button" className="quiet" onClick={() => setEditingCommentId(comment.id)}>
                          Изменить
                        </button>
                        <button type="button" className="quiet danger" onClick={() => setDeleteCommentTarget(comment)}>
                          Удалить
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </article>
            ))}

            {!readOnly ? (
              <form className="form wide" onSubmit={onAddComment} noValidate>
                <label>
                  Новый комментарий
                  <textarea aria-invalid={Boolean(commentErrors.body)} {...registerComment('body')} />
                  {commentErrors.body ? <span className="field-error">{commentErrors.body.message}</span> : null}
                </label>
                <button className="ts-button-save" type="submit" disabled={isAddingComment}>
                  {isAddingComment ? 'Добавляем…' : 'Добавить комментарий'}
                </button>
              </form>
            ) : null}
          </div>

          <aside className="panel">
            <h2>Сведения</h2>
            <dl className="facts">
              <div>
                <dt>История</dt>
                <dd>{task.story.title}</dd>
              </div>
              <div>
                <dt>Эпик</dt>
                <dd>{task.story.epicTitle}</dd>
              </div>
              <div>
                <dt>Спринт</dt>
                <dd>
                  {task.story.sprintName
                    ? `${task.story.sprintName} · ${sprintStatusLabel(task.story.sprintStatus ?? '').toLowerCase()}`
                    : 'Вне спринта'}
                </dd>
              </div>
              <div>
                <dt>Story points</dt>
                <dd>{storyPointsLabel(task.story.storyPoints)}</dd>
              </div>
              <div>
                <dt>Статус</dt>
                <dd>
                  <select
                    aria-label="Статус"
                    value={statusId}
                    onChange={(event) => setStatusId(event.target.value)}
                    disabled={readOnly}
                  >
                    {task.statuses.map((status) => {
                      const blocked = task.blocked && status.id !== task.statusId;
                      return (
                        <option key={status.id} value={status.id} disabled={blocked}>
                          {status.name}
                          {blocked ? ' - сначала закройте зависимость' : ''}
                        </option>
                      );
                    })}
                  </select>
                  {task.blocked ? (
                    <span className="note">Пока предшественники не выполнены, задача остаётся в «Новая».</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Исполнитель</dt>
                <dd>
                  <select
                    aria-label="Исполнитель"
                    value={assigneeValue}
                    onChange={(event) => setAssigneeValue(event.target.value)}
                    disabled={readOnly}
                  >
                    <option value="">Не назначен</option>
                    {userOptions.length > 0 ? (
                      <optgroup label="Участники проекта">
                        {userOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    {agentOptions.length > 0 ? (
                      <optgroup label="Агенты с действующим токеном">
                        {agentOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </select>
                </dd>
              </div>
              <div>
                <dt>Зависит от</dt>
                <dd>
                  {task.dependencies.length === 0 ? (
                    <p className="note">Нет зависимостей.</p>
                  ) : (
                    task.dependencies.map((dep) => (
                      <div className="dep-line" key={dep.id}>
                        <Link to={`/projects/${task.projectId}/tasks/${dep.id}`}>{dep.title}</Link>
                        <span className="muted small">· {dep.statusName}</span>
                        {!readOnly ? (
                          <button
                            type="button"
                            className="link-button danger small"
                            disabled={busyDependency === dep.id}
                            onClick={() => void onRemoveDependency(dep.id, dep.title)}
                          >
                            удалить
                          </button>
                        ) : null}
                      </div>
                    ))
                  )}
                  {!readOnly && dependencyOptions.length > 0 ? (
                    <div className="dep-add">
                      <select
                        aria-label="Новая задача-предшественник"
                        value={newDependencyId}
                        onChange={(event) => setNewDependencyId(event.target.value)}
                      >
                        <option value="">Выберите задачу-предшественника</option>
                        {dependencyOptions.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title} · {item.statusName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="quiet"
                        disabled={!newDependencyId || isAddingDependency}
                        onClick={() => void onAddDependency()}
                      >
                        {isAddingDependency ? 'Добавляем…' : 'Добавить зависимость'}
                      </button>
                      {dependencyError ? (
                        <span className="alert error" role="alert">
                          {dependencyError}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {!readOnly && dependencyOptions.length === 0 && allTasks.length > 0 ? (
                    <p className="note">Других подходящих задач для зависимости нет.</p>
                  ) : null}
                </dd>
              </div>
              {task.dependents.length > 0 ? (
                <div>
                  <dt>От задачи зависят</dt>
                  <dd>
                    {task.dependents.map((dep) => (
                      <div className="dep-line" key={dep.id}>
                        <Link to={`/projects/${task.projectId}/tasks/${dep.id}`}>{dep.title}</Link>
                        <span className="muted small">· {dep.statusName}</span>
                      </div>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>

            {actionError ? (
              <p className="alert error" role="alert">
                {actionError}
              </p>
            ) : null}
            {!readOnly ? (
              <div className="actions">
                <button type="button" className="ts-button-save" disabled={isSaving} onClick={() => void onSaveTask()}>
                  {isSaving ? 'Сохраняем…' : 'Сохранить задачу'}
                </button>
                <button type="button" className="quiet danger" onClick={() => setDeleteTaskOpen(true)}>
                  Удалить задачу
                </button>
              </div>
            ) : null}
            <p>
              <Link to={backLink}>Вернуться к проекту</Link>
            </p>
          </aside>
        </div>
      </div>

      {editOpen ? <TaskEditModal task={task} onClose={() => setEditOpen(false)} /> : null}
      {deleteTaskOpen ? (
        <ConfirmDialog
          title="Удалить задачу?"
          confirmLabel="Удалить задачу"
          busy={isDeletingTask}
          onClose={() => setDeleteTaskOpen(false)}
          onConfirm={() => void onConfirmDeleteTask()}
        >
          <p>
            Задача «{task.title}» будет удалена вместе с комментариями и зависимостями. Отменить это действие нельзя.
          </p>
        </ConfirmDialog>
      ) : null}
      {deleteCommentTarget ? (
        <ConfirmDialog
          title="Удалить комментарий?"
          confirmLabel="Удалить комментарий"
          busy={isDeletingComment}
          onClose={() => setDeleteCommentTarget(null)}
          onConfirm={() => void onConfirmDeleteComment()}
        >
          <p>Комментарий будет удалён без возможности восстановления.</p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
