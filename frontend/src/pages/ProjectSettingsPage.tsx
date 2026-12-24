import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useCloseProjectMutation,
  useCreateStatusMutation,
  useDeleteProjectMutation,
  useDeleteStatusMutation,
  useGetProjectQuery,
  useListStatusesQuery,
  useRenameStatusMutation,
  useReorderStatusesMutation,
  useReopenProjectMutation,
  useUpdateProjectMutation,
  type ProjectDto,
  type ProjectStatusDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel, formatDate } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const projectSchema = z.object({
  name: z.string().trim().min(1, 'Введите название проекта').max(200, 'Не более 200 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
});

type ProjectValues = z.infer<typeof projectSchema>;

const statusNameSchema = z.object({
  name: z.string().trim().min(1, 'Введите название статуса').max(120, 'Не более 120 символов'),
});
type StatusNameValues = z.infer<typeof statusNameSchema>;

function ProjectSettingsForm({ project, canEdit }: { project: ProjectDto; canEdit: boolean }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [updateProject, { isLoading }] = useUpdateProjectMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: project.name, description: project.description ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await updateProject({
        projectId: project.id,
        updateProjectDto: { name: values.name, description: values.description },
      }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Проект сохранён', 'success');
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name', 'description'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <form className="form wide" onSubmit={onSubmit} noValidate>
      <h2 className="ts-title">Основные настройки</h2>
      <p className="note">Название видно всем участникам проекта. Описание показывается на дашборде.</p>
      {serverError ? (
        <p className="alert error" role="alert">
          {serverError}
        </p>
      ) : null}
      <label>
        Название
        <input disabled={!canEdit} aria-invalid={Boolean(errors.name)} {...register('name')} />
        {errors.name ? <span className="field-error">{errors.name.message}</span> : null}
      </label>
      <label>
        Описание
        <textarea disabled={!canEdit} aria-invalid={Boolean(errors.description)} {...register('description')} />
        {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
      </label>
      {canEdit ? (
        <div className="actions">
          <button type="submit" className="ts-button-save" disabled={isLoading || !isDirty}>
            {isLoading ? 'Сохраняем…' : 'Сохранить'}
          </button>
        </div>
      ) : null}
    </form>
  );
}

function StatusFormModal({
  projectId,
  status,
  onClose,
}: {
  projectId: string;
  status?: ProjectStatusDto;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createStatus, { isLoading: isCreating }] = useCreateStatusMutation();
  const [renameStatus, { isLoading: isRenaming }] = useRenameStatusMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const isLoading = isCreating || isRenaming;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StatusNameValues>({
    resolver: zodResolver(statusNameSchema),
    defaultValues: { name: status?.name ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (status) {
        await renameStatus({ statusId: status.id, statusNameDto: values }).unwrap();
        toast.notify('Статус переименован', 'success');
      } else {
        await createStatus({ projectId, statusNameDto: values }).unwrap();
        toast.notify('Статус добавлен', 'success');
      }
      await invalidateAllData(dispatch);
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title={status ? 'Переименовать статус' : 'Новый статус'} onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">
          {status
            ? 'Агент ищет статус «В работе» по текущему названию без учёта регистра. Если переименовать его, агент будет искать новое название.'
            : 'Новый статус появится перед «Выполнена». Затем его можно переставить кнопками «Выше» и «Ниже».'}
        </p>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Название
          <input autoFocus aria-invalid={Boolean(errors.name)} {...register('name')} />
          {errors.name ? <span className="field-error">{errors.name.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Сохраняем…' : status ? 'Сохранить' : 'Создать статус'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ProjectSettingsPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const statusesQuery = useListStatusesQuery({ projectId }, { skip: !projectId });
  const [deleteStatus, { isLoading: isDeletingStatus }] = useDeleteStatusMutation();
  const [reorderStatuses] = useReorderStatusesMutation();
  const [closeProject, { isLoading: isClosing }] = useCloseProjectMutation();
  const [reopenProject, { isLoading: isReopening }] = useReopenProjectMutation();
  const [deleteProject, { isLoading: isDeleting }] = useDeleteProjectMutation();

  const [statusModal, setStatusModal] = useState<
    { kind: 'create' } | { kind: 'edit'; status: ProjectStatusDto } | null
  >(null);
  const [deleteStatusTarget, setDeleteStatusTarget] = useState<ProjectStatusDto | null>(null);
  const [busyOrder, setBusyOrder] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const project = projectQuery.data;
  const statuses = [...(statusesQuery.data ?? [])].sort((a, b) => a.position - b.position);
  usePageTitle(project ? `Настройки - ${project.name}` : 'Настройки');

  const moveStatus = async (status: ProjectStatusDto, direction: -1 | 1) => {
    const index = statuses.findIndex((item) => item.id === status.id);
    const targetIndex = index + direction;
    const neighbor = statuses[targetIndex];
    if (index < 0 || !neighbor || status.systemKey !== null || neighbor.systemKey !== null) return;
    const ids = statuses.map((item) => item.id);
    ids[index] = neighbor.id;
    ids[targetIndex] = status.id;
    setBusyOrder(true);
    try {
      await reorderStatuses({ projectId, reorderStatusesDto: { statusIds: ids } }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Порядок статусов сохранён', 'success');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    } finally {
      setBusyOrder(false);
    }
  };

  const confirmDeleteStatus = async () => {
    if (!deleteStatusTarget) return;
    try {
      await deleteStatus({ statusId: deleteStatusTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Статус «${deleteStatusTarget.name}» удалён`, 'success');
      setDeleteStatusTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Настройки проекта</h1>
        <div className="work">
          <div className="state-box" role="status">
            Загрузка проекта…
          </div>
        </div>
      </main>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Настройки проекта</h1>
        <div className="work">
          <div className="state-box" role="alert">
            <h2>Проект недоступен</h2>
            <p>{getErrorMessage(projectQuery.error)}</p>
            <div className="actions">
              <Link className="quiet" to="/projects">
                К списку проектов
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const readOnly = project.isClosed;
  const canEdit = project.isOwner && !readOnly;
  const canManageStatuses = !readOnly;

  const confirmClose = async () => {
    try {
      await closeProject({ projectId: project.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Проект закрыт и доступен только для просмотра', 'success');
      setCloseOpen(false);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const onReopen = async () => {
    try {
      await reopenProject({ projectId: project.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Проект снова открыт', 'success');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmDelete = async () => {
    try {
      await deleteProject({ projectId: project.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Проект «${project.name}» удалён`, 'success');
      setDeleteOpen(false);
      navigate('/projects');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Настройки проекта</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>
          {project.isOwner ? 'Владелец' : 'Участник'} · {readOnly ? 'закрыт' : 'открыт'}
        </span>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">
            Проект закрыт и доступен только для просмотра. Открыть его и изменить настройки может владелец в разделе
            «Участники».
          </p>
        ) : !project.isOwner ? (
          <p className="banner">
            Основные настройки проекта может менять только владелец. Статусами проекта могут управлять все участники.
          </p>
        ) : null}

        <div className="split">
          <ProjectSettingsForm key={project.id} project={project} canEdit={canEdit} />
          <section className="panel" aria-labelledby="project-facts-title">
            <h2 id="project-facts-title">Сведения о проекте</h2>
            <dl className="facts">
              <div>
                <dt>Владелец</dt>
                <dd>{project.ownerEmail}</dd>
              </div>
              <div>
                <dt>Статус</dt>
                <dd>{readOnly ? 'Закрыт - только просмотр' : 'Открыт'}</dd>
              </div>
              <div>
                <dt>Создан</dt>
                <dd>{formatDate(project.createdAt)}</dd>
              </div>
              <div>
                <dt>Участники</dt>
                <dd>{countLabel(project.membersCount, 'участник', 'участника', 'участников')}</dd>
              </div>
              <div>
                <dt>Эпики и задачи</dt>
                <dd>
                  {countLabel(project.epicsCount, 'эпик', 'эпика', 'эпиков')} ·{' '}
                  {countLabel(project.tasksCount, 'задача', 'задачи', 'задач')}
                </dd>
              </div>
            </dl>
            <p className="note">
              Участники, приглашения и передача владения находятся в разделе{' '}
              <Link to={`/projects/${project.id}/members`}>«Участники»</Link>.
            </p>
          </section>
        </div>

        <section className="panel" aria-labelledby="project-statuses-title">
          <div className="toolbar toolbar-between">
            <h2 id="project-statuses-title">Статусы проекта</h2>
            {canManageStatuses ? (
              <button type="button" className="ts-button-save" onClick={() => setStatusModal({ kind: 'create' })}>
                Создать статус
              </button>
            ) : null}
          </div>
          <p className="note">
            У проекта один набор статусов для всех досок. У задачи один статус, поэтому на всех досках он одинаковый.
            «Новая» всегда первая колонка, «Выполнена» - последняя; эти два статуса удалить и переименовать нельзя. Статус
            с задачами удалить нельзя.
          </p>
          {statusesQuery.isLoading ? (
            <div className="state-box" role="status">
              Загрузка статусов…
            </div>
          ) : statusesQuery.isError ? (
            <div className="state-box" role="alert">
              <h2>Не удалось загрузить статусы</h2>
              <p>{getErrorMessage(statusesQuery.error)}</p>
              <div className="actions">
                <button type="button" className="quiet" onClick={() => void statusesQuery.refetch()}>
                  Повторить
                </button>
              </div>
            </div>
          ) : (
            <ul className="list">
              {statuses.map((status, index) => {
                const isSystem = status.systemKey !== null;
                const canMoveUp = !isSystem && index > 1;
                const canMoveDown = !isSystem && index < statuses.length - 2;
                return (
                  <li key={status.id}>
                    <div className="row">
                      <span>
                        <span className="status-name">
                          <strong>{status.name}</strong>
                          {status.systemKey === 'new' ? <span className="badge accent">Первая</span> : null}
                          {status.systemKey === 'done' ? <span className="badge accent">Последняя</span> : null}
                          {!isSystem && status.tasksCount > 0 ? (
                            <span className="badge warn">Есть задачи: {status.tasksCount}</span>
                          ) : null}
                          {!isSystem && status.tasksCount === 0 ? <span className="badge muted">Нет задач</span> : null}
                        </span>
                        <span className="meta">
                          {status.systemKey === 'new'
                            ? 'Системный статус · первая колонка · переименовать и удалить нельзя'
                            : status.systemKey === 'done'
                              ? 'Системный статус · последняя колонка · переименовать и удалить нельзя'
                              : status.tasksCount > 0
                                ? 'Сначала переведите задачи в другой статус'
                                : 'Можно переименовать, переставить или удалить'}
                        </span>
                      </span>
                      {canManageStatuses && !isSystem ? (
                        <div className="actions status-actions">
                          <button
                            type="button"
                            className="quiet"
                            disabled={!canMoveUp || busyOrder}
                            title={canMoveUp ? 'Переставить выше' : '«Новая» всегда первая'}
                            onClick={() => void moveStatus(status, -1)}
                          >
                            Выше
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            disabled={!canMoveDown || busyOrder}
                            title={canMoveDown ? 'Переставить ниже' : '«Выполнена» всегда последняя'}
                            onClick={() => void moveStatus(status, 1)}
                          >
                            Ниже
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => setStatusModal({ kind: 'edit', status })}
                          >
                            Переименовать
                          </button>
                          <button
                            type="button"
                            className="quiet danger"
                            disabled={status.tasksCount > 0}
                            title={status.tasksCount > 0 ? 'Сначала переведите задачи в другой статус' : undefined}
                            onClick={() => setDeleteStatusTarget(status)}
                          >
                            Удалить
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {project.isOwner ? (
          <section className="panel" aria-labelledby="project-lifecycle-title">
            <h2 id="project-lifecycle-title">Закрытие и удаление проекта</h2>
            <p className="note">
              Закрытый проект доступен только для просмотра. Удалить можно только закрытый проект. Владелец выходит из
              проекта только после передачи владения.
            </p>
            <div className="actions">
              {readOnly ? (
                <>
                  <button type="button" className="quiet" disabled={isReopening} onClick={() => void onReopen()}>
                    {isReopening ? 'Открываем…' : 'Открыть проект'}
                  </button>
                  <button type="button" className="quiet danger" onClick={() => setDeleteOpen(true)}>
                    Удалить проект
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="quiet" onClick={() => setCloseOpen(true)}>
                    Закрыть проект
                  </button>
                  <button type="button" className="quiet danger" disabled title="Сначала закройте проект">
                    Удалить проект
                  </button>
                </>
              )}
            </div>
          </section>
        ) : null}
      </div>

      {statusModal?.kind === 'create' ? (
        <StatusFormModal projectId={project.id} onClose={() => setStatusModal(null)} />
      ) : null}
      {statusModal?.kind === 'edit' ? (
        <StatusFormModal projectId={project.id} status={statusModal.status} onClose={() => setStatusModal(null)} />
      ) : null}
      {deleteStatusTarget ? (
        <ConfirmDialog
          title="Удалить статус?"
          confirmLabel="Удалить статус"
          busy={isDeletingStatus}
          onClose={() => setDeleteStatusTarget(null)}
          onConfirm={() => void confirmDeleteStatus()}
        >
          <p>Статус «{deleteStatusTarget.name}» будет удалён. В нём нет задач.</p>
        </ConfirmDialog>
      ) : null}
      {closeOpen ? (
        <ConfirmDialog
          title="Закрыть проект?"
          confirmLabel="Закрыть проект"
          tone="primary"
          busy={isClosing}
          onClose={() => setCloseOpen(false)}
          onConfirm={() => void confirmClose()}
        >
          <p>
            Проект «{project.name}» станет доступен владельцу и участникам только для просмотра. Создавать и менять эпики,
            истории, задачи, спринты и доски будет нельзя. Токены агентов перестанут открывать проект. Открыть проект снова
            сможет владелец.
          </p>
        </ConfirmDialog>
      ) : null}
      {deleteOpen ? (
        <ConfirmDialog
          title="Удалить проект?"
          confirmLabel="Удалить проект безвозвратно"
          busy={isDeleting}
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => void confirmDelete()}
        >
          <p>
            Проект «{project.name}» и все его эпики, истории, задачи, спринты, доски, комментарии, приглашения и участники будут
            удалены. Токены агентов этот проект больше не откроют. Это действие нельзя отменить.
          </p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
