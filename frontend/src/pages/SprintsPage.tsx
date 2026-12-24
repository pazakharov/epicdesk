import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useActivateSprintMutation,
  useAddStoryToSprintMutation,
  useCompleteSprintMutation,
  useCreateSprintMutation,
  useDeleteSprintMutation,
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useListSprintsQuery,
  useRemoveStoryFromSprintMutation,
  useUpdateSprintMutation,
  type SprintDto,
  type StoryDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DateField } from '../components/DateField';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { formatDateRange, sprintStatusLabel, storyPointsLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const sprintSchema = z
  .object({
    name: z.string().trim().min(1, 'Введите название спринта').max(200, 'Не более 200 символов'),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Укажите дату начала в формате дд/мм/гггг'),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Укажите дату окончания в формате дд/мм/гггг'),
  })
  .refine((values) => !values.startDate || !values.endDate || values.endDate >= values.startDate, {
    path: ['endDate'],
    message: 'Дата окончания не может быть раньше даты начала',
  });

type SprintValues = z.infer<typeof sprintSchema>;

function SprintFormModal({
  projectId,
  sprint,
  onClose,
}: {
  projectId: string;
  sprint?: SprintDto;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createSprint, { isLoading: isCreating }] = useCreateSprintMutation();
  const [updateSprint, { isLoading: isUpdating }] = useUpdateSprintMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const isLoading = isCreating || isUpdating;
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SprintValues>({
    resolver: zodResolver(sprintSchema),
    defaultValues: {
      name: sprint?.name ?? '',
      startDate: sprint?.startDate ?? '',
      endDate: sprint?.endDate ?? '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (sprint) {
        await updateSprint({ sprintId: sprint.id, updateSprintDto: values }).unwrap();
        toast.notify('Спринт сохранён', 'success');
      } else {
        await createSprint({ projectId, createSprintDto: values }).unwrap();
        toast.notify('Спринт создан', 'success');
      }
      await invalidateAllData(dispatch);
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name', 'startDate', 'endDate'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title={sprint ? 'Изменить спринт' : 'Новый спринт'} onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {!sprint ? (
          <p className="note">
            Название, дата начала и дата окончания обязательны. Даты указываются в формате дд/мм/гггг. Дата окончания не
            может быть раньше начала.
          </p>
        ) : null}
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
        <div className="form-row">
          <label>
            Дата начала
            <Controller
              control={control}
              name="startDate"
              render={({ field }) => (
                <DateField
                  value={field.value}
                  onChange={field.onChange}
                  ariaInvalid={Boolean(errors.startDate)}
                />
              )}
            />
            {errors.startDate ? <span className="field-error">{errors.startDate.message}</span> : null}
          </label>
          <label>
            Дата окончания
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => (
                <DateField value={field.value} onChange={field.onChange} ariaInvalid={Boolean(errors.endDate)} />
              )}
            />
            {errors.endDate ? <span className="field-error">{errors.endDate.message}</span> : null}
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? (sprint ? 'Сохраняем…' : 'Создаём…') : sprint ? 'Сохранить' : 'Создать спринт'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type StoryOption = StoryDto & { epicTitle: string };

function AddStoryToSprintModal({
  sprints,
  stories,
  onClose,
}: {
  sprints: SprintDto[];
  stories: StoryOption[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [addStoryToSprint] = useAddStoryToSprintMutation();
  const addableSprints = sprints.filter((sprint) => sprint.status !== 'completed');
  const [targetSprintId, setTargetSprintId] = useState(addableSprints[0]?.id ?? '');
  const [storyToAddId, setStoryToAddId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedTargetId = addableSprints.some((sprint) => sprint.id === targetSprintId)
    ? targetSprintId
    : (addableSprints[0]?.id ?? '');
  const addStoryOptions = stories.filter((story) => story.sprintId !== selectedTargetId);

  const onSubmit = async () => {
    if (!selectedTargetId || !storyToAddId) return;
    setError(null);
    setBusy(true);
    try {
      await addStoryToSprint({ sprintId: selectedTargetId, storyId: storyToAddId }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('История добавлена в спринт', 'success');
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Добавить историю в спринт" onClose={onClose}>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit();
        }}
      >
        <p className="note">
          В запланированный или активный спринт можно добавить историю без спринта или перенести её из другого спринта.
          Из завершённого спринта историю можно перенести только в запланированный - кнопкой «Перенести» в строке истории.
        </p>
        {error ? (
          <p className="alert error" role="alert">
            {error}
          </p>
        ) : null}
        {addableSprints.length === 0 || stories.length === 0 ? (
          <p className="note">
            {addableSprints.length === 0
              ? 'Нет запланированных или активных спринтов для добавления историй.'
              : 'В проекте пока нет историй. Создайте эпик и историю в разделе «Эпики».'}
          </p>
        ) : (
          <>
            <label>
              Спринт
              <select
                autoFocus
                value={selectedTargetId}
                onChange={(event) => {
                  setTargetSprintId(event.target.value);
                  setStoryToAddId('');
                }}
              >
                {addableSprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name} · {sprintStatusLabel(sprint.status).toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              История
              <select value={storyToAddId} onChange={(event) => setStoryToAddId(event.target.value)}>
                <option value="">Выберите историю</option>
                {addStoryOptions.map((story) => (
                  <option key={story.id} value={story.id}>
                    {story.title}
                    {story.sprint
                      ? ` - ${story.sprint.name} (${sprintStatusLabel(story.sprint.status).toLowerCase()})`
                      : ' - без спринта'}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          <button
            type="submit"
            className="ts-button-save"
            disabled={!storyToAddId || !selectedTargetId || busy || addableSprints.length === 0 || stories.length === 0}
          >
            {busy ? 'Добавляем…' : 'Добавить в спринт'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function SprintsPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const sprintsQuery = useListSprintsQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });

  const [deleteSprint, { isLoading: isDeleting }] = useDeleteSprintMutation();
  const [activateSprint, { isLoading: isActivating }] = useActivateSprintMutation();
  const [completeSprint, { isLoading: isCompleting }] = useCompleteSprintMutation();
  const [addStoryToSprint] = useAddStoryToSprintMutation();
  const [removeStoryFromSprint] = useRemoveStoryFromSprintMutation();

  const [formModal, setFormModal] = useState<{ kind: 'create' } | { kind: 'edit'; sprint: SprintDto } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SprintDto | null>(null);
  const [completeTarget, setCompleteTarget] = useState<SprintDto | null>(null);
  const [addStoryOpen, setAddStoryOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'planned' | 'completed'>('all');
  const [sortBy, setSortBy] = useState<'startDate' | 'createdAt'>('startDate');
  const [busyStory, setBusyStory] = useState<string | null>(null);
  const [transferTargets, setTransferTargets] = useState<Record<string, string>>({});
  const [storyError, setStoryError] = useState<string | null>(null);

  const project = projectQuery.data;
  usePageTitle(project ? `Спринты - ${project.name}` : 'Спринты');

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Спринты</h1>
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
        <h1 className="title ts-title">Спринты</h1>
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
  const sprints = sprintsQuery.data ?? [];
  const sortedSprints = [...sprints].sort((a, b) => {
    if (sortBy === 'startDate') {
      return a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt);
    }
    return b.createdAt.localeCompare(a.createdAt) || a.startDate.localeCompare(b.startDate);
  });
  const visibleSprints =
    statusFilter === 'all' ? sortedSprints : sortedSprints.filter((sprint) => sprint.status === statusFilter);
  const activeSprint = sprints.find((sprint) => sprint.status === 'active') ?? null;
  const plannedSprints = sprints.filter((sprint) => sprint.status === 'planned');

  const stories = (treeQuery.data?.epics ?? []).flatMap((epic) =>
    epic.stories.map((story) => ({ ...story, epicTitle: epic.title })),
  );
  const sprintNameById = new Map(sprints.map((sprint) => [sprint.id, sprint.name]));

  const activate = async (sprint: SprintDto) => {
    try {
      await activateSprint({ sprintId: sprint.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Спринт «${sprint.name}» активен`, 'success');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmComplete = async () => {
    if (!completeTarget) return;
    try {
      await completeSprint({ sprintId: completeTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Спринт «${completeTarget.name}» завершён. Истории остались в нём.`, 'success');
      setCompleteTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteSprint({ sprintId: deleteTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Спринт «${deleteTarget.name}» удалён`, 'success');
      setDeleteTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const onRemoveStory = async (sprintId: string, storyId: string, title: string) => {
    setStoryError(null);
    const key = `remove:${sprintId}:${storyId}`;
    setBusyStory(key);
    try {
      await removeStoryFromSprint({ sprintId, storyId }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`История «${title}» убрана из спринта`, 'success');
    } catch (error) {
      setStoryError(getErrorMessage(error));
    } finally {
      setBusyStory(null);
    }
  };

  const onTransferFromCompleted = async (sprint: SprintDto, storyId: string, title: string) => {
    const target = transferTargets[storyId];
    if (!target) return;
    setStoryError(null);
    const key = `transfer:${sprint.id}:${storyId}`;
    setBusyStory(key);
    try {
      await addStoryToSprint({ sprintId: target, storyId }).unwrap();
      await invalidateAllData(dispatch);
      setTransferTargets((current) => ({ ...current, [storyId]: '' }));
      toast.notify(`История «${title}» перенесена в «${sprintNameById.get(target) ?? 'спринт'}»`, 'success');
    } catch (error) {
      setStoryError(getErrorMessage(error));
    } finally {
      setBusyStory(null);
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Спринты</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>{activeSprint ? `Активен: ${activeSprint.name}` : 'Нет активного спринта'}</span>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Менять спринты и состав историй нельзя.</p>
        ) : null}
        <p className="note">
          В проекте одновременно активен только один спринт. Спринты могут пересекаться по датам. История находится не больше
          чем в одном спринте. Зависимую историю можно добавить в спринт, только если предшественник уже в этом же или
          завершённом спринте.
        </p>

        <div className="toolbar toolbar-between">
          <h2 className="ts-title" style={{ margin: 0, fontSize: '1.05rem' }}>
            Спринты проекта
          </h2>
          {!readOnly ? (
            <div className="actions">
              <button type="button" className="quiet" onClick={() => setAddStoryOpen(true)}>
                Добавить историю
              </button>
              <button type="button" className="ts-button-save" onClick={() => setFormModal({ kind: 'create' })}>
                Создать спринт
              </button>
            </div>
          ) : null}
        </div>

        {sprints.length > 0 ? (
          <div className="toolbar list-filters" aria-label="Фильтры и сортировка спринтов">
            <label>
              Статус
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                <option value="all">Все статусы</option>
                <option value="active">Активный</option>
                <option value="planned">Запланированный</option>
                <option value="completed">Завершённый</option>
              </select>
            </label>
            <label>
              Сортировка
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
                <option value="startDate">По дате начала</option>
                <option value="createdAt">По дате создания</option>
              </select>
            </label>
          </div>
        ) : null}

        {sprintsQuery.isLoading || treeQuery.isLoading ? (
          <div className="state-box" role="status">
            Загрузка спринтов…
          </div>
        ) : sprintsQuery.isError ? (
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить спринты</h2>
            <p>{getErrorMessage(sprintsQuery.error)}</p>
            <div className="actions">
              <button type="button" className="quiet" onClick={() => void sprintsQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        ) : (
          <>
            {sprints.length === 0 ? (
              <div className="state-box">
                <h2>Спринтов пока нет</h2>
                <p>Нажмите «Создать спринт», добавьте в него истории и сделайте активным.</p>
              </div>
            ) : visibleSprints.length === 0 ? (
              <div className="state-box">
                <h2>Спринтов с выбранным статусом нет</h2>
                <p>Измените фильтр по статусу.</p>
              </div>
            ) : (
              <ul className="list">
                {visibleSprints.map((sprint) => (
                  <li className="sprint-item" key={sprint.id}>
                    <div className="sprint-row">
                      <div className="sprint-summary">
                        <span className="status-name">
                          <strong>{sprint.name}</strong>
                          <span
                            className={`badge ${
                              sprint.status === 'active' ? 'ok' : sprint.status === 'completed' ? 'muted' : 'accent'
                            }`}
                          >
                            {sprintStatusLabel(sprint.status)}
                          </span>
                          <span className="badge muted">
                            {sprint.storyCount === 0
                              ? 'историй нет'
                              : `${sprint.storyCount} ${sprint.storyCount === 1 ? 'история' : sprint.storyCount < 5 ? 'истории' : 'историй'}`}
                          </span>
                          <span className="badge muted" title="Сумма story points историй спринта">
                            SP: {sprint.totalStoryPoints}
                          </span>
                        </span>
                        <span className="meta">
                          {formatDateRange(sprint.startDate, sprint.endDate)}
                          {sprint.status === 'completed' && sprint.storyCount > 0
                            ? ' · незавершённые истории остаются здесь до ручного переноса'
                            : ''}
                        </span>
                      </div>
                      {!readOnly && sprint.status !== 'completed' ? (
                        <div className="actions sprint-actions">
                          {sprint.status === 'planned' ? (
                            <button
                              type="button"
                              className="quiet"
                              disabled={Boolean(activeSprint) || isActivating}
                              title={
                                activeSprint
                                  ? `Сначала завершите активный спринт «${activeSprint.name}»`
                                  : 'Сделать спринт активным'
                              }
                              onClick={() => void activate(sprint)}
                            >
                              Сделать активным
                            </button>
                          ) : (
                            <button type="button" className="quiet" onClick={() => setCompleteTarget(sprint)}>
                              Завершить спринт
                            </button>
                          )}
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => setFormModal({ kind: 'edit', sprint })}
                          >
                            Изменить
                          </button>
                          {sprint.status === 'planned' ? (
                            <button
                              type="button"
                              className="quiet danger"
                              disabled={sprint.storyCount > 0}
                              title={sprint.storyCount > 0 ? 'Нельзя удалить спринт, в котором есть истории' : undefined}
                              onClick={() => setDeleteTarget(sprint)}
                            >
                              Удалить
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {sprint.stories.length > 0 ? (
                      <ul className="sprint-stories">
                        {sprint.stories.map((story) => {
                          const busyRemove = busyStory === `remove:${sprint.id}:${story.storyId}`;
                          const busyTransfer = busyStory === `transfer:${sprint.id}:${story.storyId}`;
                          return (
                            <li key={story.storyId}>
                              <div className="sprint-story-title">
                                <span>{story.title}</span>
                                <span className="meta">· {story.epicTitle}</span>
                                <span className="meta">· {storyPointsLabel(story.storyPoints)}</span>
                              </div>
                              {!readOnly ? (
                                <div className="sprint-story-actions">
                                  {sprint.status === 'completed' ? (
                                    plannedSprints.length > 0 ? (
                                      <>
                                        <select
                                          aria-label={`Куда перенести историю «${story.title}»`}
                                          value={transferTargets[story.storyId] ?? ''}
                                          onChange={(event) =>
                                            setTransferTargets((current) => ({
                                              ...current,
                                              [story.storyId]: event.target.value,
                                            }))
                                          }
                                        >
                                          <option value="">Куда перенести…</option>
                                          {plannedSprints.map((planned) => (
                                            <option key={planned.id} value={planned.id}>
                                              {planned.name}
                                            </option>
                                          ))}
                                        </select>
                                        <button
                                          type="button"
                                          className="quiet"
                                          disabled={!transferTargets[story.storyId] || busyTransfer}
                                          onClick={() =>
                                            void onTransferFromCompleted(sprint, story.storyId, story.title)
                                          }
                                        >
                                          {busyTransfer ? 'Переносим…' : 'Перенести'}
                                        </button>
                                      </>
                                    ) : (
                                      <span className="note">Нет запланированных спринтов для переноса</span>
                                    )
                                  ) : (
                                    <button
                                      type="button"
                                      className="quiet"
                                      disabled={busyRemove}
                                      onClick={() => void onRemoveStory(sprint.id, story.storyId, story.title)}
                                    >
                                      {busyRemove ? 'Убираем…' : 'Убрать'}
                                    </button>
                                  )}
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {storyError ? (
              <p className="alert error" role="alert">
                {storyError}
              </p>
            ) : null}

          </>
        )}
      </div>

      {addStoryOpen && !readOnly ? (
        <AddStoryToSprintModal sprints={sprints} stories={stories} onClose={() => setAddStoryOpen(false)} />
      ) : null}
      {formModal?.kind === 'create' ? (
        <SprintFormModal projectId={project.id} onClose={() => setFormModal(null)} />
      ) : null}
      {formModal?.kind === 'edit' ? (
        <SprintFormModal projectId={project.id} sprint={formModal.sprint} onClose={() => setFormModal(null)} />
      ) : null}
      {completeTarget ? (
        <ConfirmDialog
          title="Завершить спринт?"
          confirmLabel="Завершить спринт"
          tone="primary"
          busy={isCompleting}
          onClose={() => setCompleteTarget(null)}
          onConfirm={() => void confirmComplete()}
        >
          <p>
            Спринт «{completeTarget.name}» станет завершённым. Незавершённые истории останутся в нём, пока вы вручную не
            перенесёте их в запланированный спринт. Удалить завершённый спринт будет нельзя.
          </p>
        </ConfirmDialog>
      ) : null}
      {deleteTarget ? (
        <ConfirmDialog
          title="Удалить спринт?"
          confirmLabel="Удалить спринт"
          busy={isDeleting}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        >
          <p>Спринт «{deleteTarget.name}» будет удалён. В нём нет историй.</p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
