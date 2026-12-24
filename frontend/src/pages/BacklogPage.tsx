import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type FormEvent } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useAddStoryDependencyMutation,
  useAddStoryToSprintMutation,
  useCreateStoryMutation,
  useCreateTaskMutation,
  useDeleteStoryMutation,
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useListSprintsQuery,
  useRemoveStoryDependencyMutation,
  useRemoveStoryFromSprintMutation,
  useUpdateStoryMutation,
  type SprintDto,
  type StoryDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel, sprintStatusLabel, storyPointsLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const STORY_POINT_OPTIONS = [1, 2, 3, 5, 8, 13, 21] as const;

const storySchema = z.object({
  epicId: z.string().min(1, 'Выберите эпик'),
  title: z.string().trim().min(1, 'Введите название истории').max(300, 'Не более 300 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
  storyPoints: z.string(),
  dependencyIds: z.array(z.string()),
  sprintId: z.string(),
});
type StoryValues = z.infer<typeof storySchema>;

function storyPointsPayload(value: string): (typeof STORY_POINT_OPTIONS)[number] | null {
  return value === '' ? null : (Number(value) as (typeof STORY_POINT_OPTIONS)[number]);
}

const taskSchema = z.object({
  title: z.string().trim().min(1, 'Введите название задачи').max(300, 'Не более 300 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
});
type TaskValues = z.infer<typeof taskSchema>;

interface StoryDependencyOption {
  id: string;
  title: string;
  epicTitle: string;
}

function dependenciesAllowSprint(story: StoryDto, sprintId: string): boolean {
  return story.dependencies.every(
    (dependency) => dependency.sprintId === sprintId || dependency.sprintStatus === 'completed',
  );
}

function DependencySelect({ control, candidates }: { control: Control<StoryValues>; candidates: StoryDependencyOption[] }) {
  return (
    <Controller
      control={control}
      name="dependencyIds"
      render={({ field }) => (
        <DependencyPicker value={field.value ?? []} onChange={field.onChange} candidates={candidates} />
      )}
    />
  );
}

function DependencyPicker({
  value,
  onChange,
  candidates,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  candidates: StoryDependencyOption[];
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedIds = new Set(value);
  const selectedOptions = candidates.filter((item) => selectedIds.has(item.id));
  const normalizedQuery = query.trim().toLowerCase();
  const available = candidates.filter(
    (item) =>
      !selectedIds.has(item.id) &&
      (normalizedQuery === '' || `${item.title} ${item.epicTitle}`.toLowerCase().includes(normalizedQuery)),
  );

  const addDependency = (id: string) => onChange([...value, id]);
  const removeDependency = (id: string) => onChange(value.filter((item) => item !== id));

  return (
    <fieldset className="dep-picker">
      <legend>Зависит от</legend>
      {selectedOptions.length === 0 ? (
        <p className="note">Зависимости не выбраны.</p>
      ) : (
        <div className="chips">
          {selectedOptions.map((item) => (
            <span className="chip" key={item.id}>
              <span>
                {item.title} <small className="meta">- {item.epicTitle}</small>
              </span>
              <button
                type="button"
                aria-label={`Убрать зависимость от «${item.title}»`}
                onClick={() => removeDependency(item.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {candidates.length === 0 ? (
        <p className="note">Других историй в проекте пока нет.</p>
      ) : (
        <>
          <div className="dep-picker-actions">
            <button
              type="button"
              className="quiet"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((open) => !open)}
            >
              {pickerOpen ? 'Скрыть выбор' : 'Добавить историю'}
            </button>
          </div>
          {pickerOpen ? (
            <div className="dep-picker-dropdown">
              <label>
                Поиск истории
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Название истории или эпика"
                />
              </label>
              {available.length === 0 ? (
                <p className="note">Подходящих историй не найдено.</p>
              ) : (
                <ul className="dep-picker-options">
                  {available.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="dep-option" onClick={() => addDependency(item.id)}>
                        <span>{item.title}</span>
                        <small>{item.epicTitle}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </>
      )}
      <span className="note">
        Можно добавить несколько историй. Все они должны быть выполнены раньше этой; циклы и конфликты спринтов отклоняются.
      </span>
    </fieldset>
  );
}

function StoryEditModal({
  story,
  epics,
  stories,
  sprints,
  onClose,
}: {
  story: StoryDto;
  epics: { id: string; title: string }[];
  stories: StoryDependencyOption[];
  sprints: SprintDto[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [updateStory, { isLoading }] = useUpdateStoryMutation();
  const [addDependency] = useAddStoryDependencyMutation();
  const [removeDependency] = useRemoveStoryDependencyMutation();
  const [addStoryToSprint] = useAddStoryToSprintMutation();
  const [removeStoryFromSprint] = useRemoveStoryFromSprintMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const currentSprintId = story.sprintId ?? '';
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StoryValues>({
    resolver: zodResolver(storySchema),
    defaultValues: {
      epicId: story.epicId,
      title: story.title,
      description: story.description ?? '',
      storyPoints: story.storyPoints != null ? String(story.storyPoints) : '',
      dependencyIds: story.dependencies.map((dep) => dep.id),
      sprintId: currentSprintId,
    },
  });
  const candidates = stories.filter((item) => item.id !== story.id);
  const sprintOptions = sprints.filter((sprint) => sprint.status !== 'completed' || sprint.id === currentSprintId);
  const currentSprintCompleted = story.sprint?.status === 'completed';

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await updateStory({
        storyId: story.id,
        updateStoryDto: {
          epicId: values.epicId,
          title: values.title,
          description: values.description,
          storyPoints: storyPointsPayload(values.storyPoints),
        },
      }).unwrap();
      const errors: string[] = [];
      const existingDependencies = story.dependencies.map((dep) => dep.id);
      const selectedDependencies = new Set(values.dependencyIds);
      for (const predecessorStoryId of values.dependencyIds) {
        if (existingDependencies.includes(predecessorStoryId)) continue;
        try {
          await addDependency({
            storyId: story.id,
            createStoryDependencyDto: { predecessorStoryId },
          }).unwrap();
        } catch (error) {
          errors.push(getErrorMessage(error));
        }
      }
      for (const predecessorStoryId of existingDependencies) {
        if (selectedDependencies.has(predecessorStoryId)) continue;
        try {
          await removeDependency({ storyId: story.id, predecessorStoryId }).unwrap();
        } catch (error) {
          errors.push(getErrorMessage(error));
        }
      }
      if (values.sprintId !== currentSprintId) {
        try {
          if (values.sprintId === '') {
            await removeStoryFromSprint({ sprintId: currentSprintId, storyId: story.id }).unwrap();
          } else {
            await addStoryToSprint({ sprintId: values.sprintId, storyId: story.id }).unwrap();
          }
        } catch (error) {
          errors.push(getErrorMessage(error));
        }
      }
      await invalidateAllData(dispatch);
      if (errors.length > 0) {
        toast.notify(`История сохранена, но не все изменения применены: ${errors.join('; ')}`, 'error');
      } else {
        toast.notify('История сохранена', 'success');
      }
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['epicId', 'title', 'description', 'storyPoints'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title="Изменить историю" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Эпик
          <select autoFocus aria-invalid={Boolean(errors.epicId)} {...register('epicId')}>
            {epics.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epic.title}
              </option>
            ))}
          </select>
          {errors.epicId ? <span className="field-error">{errors.epicId.message}</span> : null}
        </label>
        <label>
          Название
          <input aria-invalid={Boolean(errors.title)} {...register('title')} />
          {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
        </label>
        <label>
          Описание
          <textarea aria-invalid={Boolean(errors.description)} {...register('description')} />
          {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
        </label>
        <label>
          Story points
          <select aria-invalid={Boolean(errors.storyPoints)} {...register('storyPoints')}>
            <option value="">Не оценена</option>
            {STORY_POINT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          {errors.storyPoints ? <span className="field-error">{errors.storyPoints.message}</span> : null}
        </label>
        <label>
          Спринт
          <select {...register('sprintId')}>
            <option value="" disabled={currentSprintCompleted}>
              Вне спринта
            </option>
            {sprintOptions.map((sprint) => (
              <option
                key={sprint.id}
                value={sprint.id}
                disabled={
                  (currentSprintCompleted && sprint.status !== 'planned' && sprint.id !== currentSprintId) ||
                  !dependenciesAllowSprint(story, sprint.id)
                }
              >
                {sprint.name} · {sprintStatusLabel(sprint.status).toLowerCase()}
              </option>
            ))}
          </select>
          <span className="note">
            Здесь можно сменить спринт или убрать историю из спринта.
            {story.dependencies.length > 0
              ? ' В спринт можно перенести историю, только если все её предшественники уже в этом же или в завершённом спринте.'
              : ''}
            {currentSprintCompleted
              ? ' История находится в завершённом спринте - перенести её можно только в запланированный спринт.'
              : ''}
          </span>
        </label>
        <DependencySelect control={control} candidates={candidates} />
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

function TaskCreateModal({ story, onClose }: { story: StoryDto; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createTask, { isLoading }] = useCreateTaskMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TaskValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: { title: '', description: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await createTask({
        storyId: story.id,
        createTaskDto: { title: values.title, description: values.description || undefined },
      }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Задача создана в статусе «Новая»', 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['title', 'description'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title="Новая задача" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">История: «{story.title}». Новая задача получит статус «Новая».</p>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Название задачи
          <input autoFocus placeholder="Что нужно сделать" aria-invalid={Boolean(errors.title)} {...register('title')} />
          {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
        </label>
        <label>
          Описание (необязательно)
          <textarea aria-invalid={Boolean(errors.description)} {...register('description')} />
          {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Добавляем…' : 'Добавить задачу'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TakeStoryToSprintModal({
  projectId,
  story,
  sprints,
  onClose,
}: {
  projectId: string;
  story: StoryDto;
  sprints: SprintDto[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [addStoryToSprint, { isLoading }] = useAddStoryToSprintMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const nonCompletedSprints = sprints.filter((sprint) => sprint.status !== 'completed');
  const addableSprints = nonCompletedSprints.filter((sprint) => dependenciesAllowSprint(story, sprint.id));
  const defaultSprintId =
    addableSprints.find((sprint) => sprint.status === 'active')?.id ?? addableSprints[0]?.id ?? '';
  const [sprintId, setSprintId] = useState(defaultSprintId);
  const selectedSprintId = addableSprints.some((sprint) => sprint.id === sprintId) ? sprintId : defaultSprintId;
  const blockedDependencies = story.dependencies.filter((dependency) => dependency.sprintStatus !== 'completed');

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSprintId) return;
    setServerError(null);
    try {
      await addStoryToSprint({ sprintId: selectedSprintId, storyId: story.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`История «${story.title}» взята в спринт`, 'success');
      onClose();
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  };

  return (
    <Modal title="Взять в спринт" onClose={onClose}>
      <form className="form" onSubmit={(event) => void onSubmit(event)} noValidate>
        <p className="note">
          История «{story.title}».{' '}
          {story.sprint
            ? `Сейчас она в спринте «${story.sprint.name}» - выбор другого спринта перенесёт её.`
            : 'История пока вне спринта.'}
        </p>
        {blockedDependencies.length > 0 ? (
          <p className="note">
            История зависит от: {blockedDependencies.map((dependency) => `«${dependency.title}»`).join(', ')}. Взять её
            можно только в спринт, где уже находится предшественник, или когда спринт предшественника завершён.
          </p>
        ) : null}
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        {nonCompletedSprints.length === 0 ? (
          <p className="note">
            Нет запланированных или активных спринтов.{' '}
            <Link to={`/projects/${projectId}/sprints`}>Создайте спринт</Link>.
          </p>
        ) : addableSprints.length === 0 ? (
          <p className="note">
            Нет подходящего спринта: сначала добавьте историю-предшественника в тот же запланированный или активный спринт
            либо завершите спринт с предшественником.
          </p>
        ) : (
          <label>
            Спринт
            <select autoFocus value={selectedSprintId} onChange={(event) => setSprintId(event.target.value)}>
              {addableSprints.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.name} · {sprintStatusLabel(sprint.status).toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button
            type="submit"
            className="ts-button-save"
            disabled={!selectedSprintId || isLoading || addableSprints.length === 0}
          >
            {isLoading ? 'Берём…' : 'Взять в спринт'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CreateStoryModal({
  epics,
  stories,
  onClose,
}: {
  epics: { id: string; title: string }[];
  stories: StoryDependencyOption[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createStory, { isLoading }] = useCreateStoryMutation();
  const [addDependency] = useAddStoryDependencyMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<StoryValues>({
    resolver: zodResolver(storySchema),
    defaultValues: {
      epicId: epics[0]?.id ?? '',
      title: '',
      description: '',
      storyPoints: '',
      dependencyIds: [],
      sprintId: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createStory({
        epicId: values.epicId,
        createStoryDto: {
          title: values.title,
          description: values.description || undefined,
          storyPoints: storyPointsPayload(values.storyPoints),
        },
      }).unwrap();
      const dependencyErrors: string[] = [];
      for (const predecessorStoryId of values.dependencyIds) {
        try {
          await addDependency({
            storyId: created.id,
            createStoryDependencyDto: { predecessorStoryId },
          }).unwrap();
        } catch (error) {
          dependencyErrors.push(getErrorMessage(error));
        }
      }
      await invalidateAllData(dispatch);
      if (dependencyErrors.length > 0) {
        toast.notify(`История создана, но не все зависимости добавлены: ${dependencyErrors.join('; ')}`, 'error');
      } else {
        toast.notify('История создана', 'success');
      }
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['epicId', 'title', 'description', 'storyPoints'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title="Новая история" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">
          История входит в выбранный эпик. Взять её в спринт можно кнопкой «Взять в спринт» в бэклоге.
        </p>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Эпик
          <select autoFocus aria-invalid={Boolean(errors.epicId)} {...register('epicId')}>
            <option value="">Выберите эпик</option>
            {epics.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epic.title}
              </option>
            ))}
          </select>
          {errors.epicId ? <span className="field-error">{errors.epicId.message}</span> : null}
        </label>
        <label>
          Название
          <input aria-invalid={Boolean(errors.title)} {...register('title')} />
          {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
        </label>
        <label>
          Описание
          <textarea aria-invalid={Boolean(errors.description)} {...register('description')} />
          {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
        </label>
        <label>
          Story points
          <select aria-invalid={Boolean(errors.storyPoints)} {...register('storyPoints')}>
            <option value="">Не оценена</option>
            {STORY_POINT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          {errors.storyPoints ? <span className="field-error">{errors.storyPoints.message}</span> : null}
        </label>
        <DependencySelect control={control} candidates={stories} />
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Создаём…' : 'Создать историю'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BacklogPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });
  const sprintsQuery = useListSprintsQuery({ projectId }, { skip: !projectId });
  const [deleteStory, { isLoading: isDeletingStory }] = useDeleteStoryMutation();
  const [createOpen, setCreateOpen] = useState(false);
  const [epicFilter, setEpicFilter] = useState('all');
  const [sprintFilter, setSprintFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<StoryDto | null>(null);
  const [storyModal, setStoryModal] = useState<
    | { kind: 'story-edit'; story: StoryDto }
    | { kind: 'task-create'; story: StoryDto }
    | { kind: 'take-sprint'; story: StoryDto }
    | null
  >(null);

  const project = projectQuery.data;
  const epics = useMemo(() => treeQuery.data?.epics ?? [], [treeQuery.data]);
  const stories = epics.flatMap((epic) => epic.stories.map((story) => ({ story, epic })));
  const sprints = sprintsQuery.data ?? [];
  const selectedEpicFilter = epicFilter !== 'all' && epics.some((epic) => epic.id === epicFilter) ? epicFilter : 'all';
  const selectedSprintFilter =
    sprintFilter === 'all' || sprintFilter === 'none' || sprints.some((sprint) => sprint.id === sprintFilter)
      ? sprintFilter
      : 'all';
  const visibleStories = stories.filter(({ story, epic }) => {
    const epicMatches = selectedEpicFilter === 'all' || epic.id === selectedEpicFilter;
    const sprintMatches =
      selectedSprintFilter === 'all' ||
      (selectedSprintFilter === 'none' ? !story.sprintId : story.sprintId === selectedSprintFilter);
    return epicMatches && sprintMatches;
  });
  const filtersActive = selectedEpicFilter !== 'all' || selectedSprintFilter !== 'all';
  const dependencyOptions: StoryDependencyOption[] = stories.map(({ story, epic }) => ({
    id: story.id,
    title: story.title,
    epicTitle: epic.title,
  }));

  usePageTitle(project ? `Бэклог - ${project.name}` : 'Бэклог');

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Бэклог</h1>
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
        <h1 className="title ts-title">Бэклог</h1>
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

  const confirmDeleteStory = async () => {
    if (!deleteTarget) return;
    try {
      await deleteStory({ storyId: deleteTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`История «${deleteTarget.title}» удалена`, 'success');
      setDeleteTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Бэклог</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>{countLabel(stories.length, 'история', 'истории', 'историй')}</span>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Открыть его может владелец в разделе «Участники».</p>
        ) : null}
        <p className="note">В бэклоге собраны все истории проекта. Новая история создаётся внутри эпика.</p>

        <div className="toolbar toolbar-between">
          <h2 className="ts-title" style={{ margin: 0, fontSize: '1.05rem' }}>
            Истории проекта
          </h2>
          {!readOnly ? (
            <button
              type="button"
              className="ts-button-save"
              disabled={epics.length === 0}
              title={epics.length === 0 ? 'Сначала создайте эпик' : undefined}
              onClick={() => setCreateOpen(true)}
            >
              Создать историю
            </button>
          ) : null}
        </div>

        {!treeQuery.isLoading && !treeQuery.isError && epics.length === 0 && !readOnly ? (
          <p className="note">
            В проекте пока нет эпиков. <Link to={`/projects/${project.id}/epics`}>Создайте эпик</Link>, чтобы добавить
            историю.
          </p>
        ) : null}

        {!treeQuery.isLoading && !treeQuery.isError && stories.length > 0 ? (
          <div className="toolbar list-filters" aria-label="Фильтры бэклога">
            <label>
              Эпик
              <select value={selectedEpicFilter} onChange={(event) => setEpicFilter(event.target.value)}>
                <option value="all">Все эпики</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.id}>
                    {epic.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Спринт
              <select value={selectedSprintFilter} onChange={(event) => setSprintFilter(event.target.value)}>
                <option value="all">Все спринты</option>
                <option value="none">Без спринта</option>
                {sprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name} · {sprintStatusLabel(sprint.status).toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            {filtersActive ? (
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  setEpicFilter('all');
                  setSprintFilter('all');
                }}
              >
                Сбросить
              </button>
            ) : null}
          </div>
        ) : null}

        {treeQuery.isLoading ? (
          <div className="state-box" role="status">
            Загрузка историй…
          </div>
        ) : treeQuery.isError ? (
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить бэклог</h2>
            <p>{getErrorMessage(treeQuery.error)}</p>
            <div className="actions">
              <button type="button" className="quiet" onClick={() => void treeQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        ) : stories.length === 0 ? (
          <div className="state-box">
            <h2>В бэклоге пока нет историй</h2>
            <p>Нажмите «Создать историю», чтобы добавить первую.</p>
          </div>
        ) : visibleStories.length === 0 ? (
          <div className="state-box">
            <h2>По выбранным фильтрам историй нет</h2>
            <p>Измените фильтр эпика или спринта.</p>
          </div>
        ) : (
          <ul className="list">
            {visibleStories.map(({ story, epic }) => {
              const tasks = story.tasks;
              const doneCount = tasks.filter((task) => task.statusSystemKey === 'done').length;
              return (
                <li key={story.id}>
                  <div className="row">
                    <span>
                      <strong>{story.title}</strong>
                      {story.description ? <span className="meta backlog-desc">{story.description}</span> : null}
                      <span className="meta">
                        Эпик: {epic.title} ·{' '}
                        {story.sprint
                          ? `Спринт: ${story.sprint.name} · ${sprintStatusLabel(story.sprint.status).toLowerCase()}`
                          : 'Вне спринта'}{' '}
                        · {storyPointsLabel(story.storyPoints)}
                      </span>
                    </span>
                    <div className="backlog-actions">
                      <span className="meta backlog-side">
                        {countLabel(tasks.length, 'задача', 'задачи', 'задач')}
                        {tasks.length > 0 ? ` · ${doneCount} выполнено` : ''}
                        {story.dependencies.length > 0
                          ? ` · зависит от: ${countLabel(story.dependencies.length, 'истории', 'историй', 'историй')}`
                          : ''}
                      </span>
                      {!readOnly ? (
                        <div className="actions">
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => setStoryModal({ kind: 'story-edit', story })}
                          >
                            Изменить
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => setStoryModal({ kind: 'task-create', story })}
                          >
                            Добавить задачу
                          </button>
                          {!story.sprintId ? (
                            <button
                              type="button"
                              className="quiet"
                              onClick={() => setStoryModal({ kind: 'take-sprint', story })}
                            >
                              Взять в спринт
                            </button>
                          ) : null}
                          <button type="button" className="quiet danger" onClick={() => setDeleteTarget(story)}>
                            Удалить
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {createOpen && !readOnly && epics.length > 0 ? (
        <CreateStoryModal epics={epics} stories={dependencyOptions} onClose={() => setCreateOpen(false)} />
      ) : null}
      {storyModal?.kind === 'story-edit' ? (
        <StoryEditModal
          story={storyModal.story}
          epics={epics}
          stories={dependencyOptions}
          sprints={sprints}
          onClose={() => setStoryModal(null)}
        />
      ) : null}
      {storyModal?.kind === 'task-create' ? (
        <TaskCreateModal story={storyModal.story} onClose={() => setStoryModal(null)} />
      ) : null}
      {storyModal?.kind === 'take-sprint' ? (
        <TakeStoryToSprintModal
          projectId={project.id}
          story={storyModal.story}
          sprints={sprints}
          onClose={() => setStoryModal(null)}
        />
      ) : null}
      {deleteTarget ? (
        <ConfirmDialog
          title="Удалить историю?"
          confirmLabel="Удалить историю"
          busy={isDeletingStory}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDeleteStory()}
        >
          <p>
            История «{deleteTarget.title}» будет удалена
            {deleteTarget.tasks.length > 0
              ? ` вместе с ${countLabel(deleteTarget.tasks.length, 'задачей', 'задачами', 'задачами')}`
              : ''}
            , комментариями и зависимостями. Отменить это действие нельзя.
          </p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
