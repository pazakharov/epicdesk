import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useCreateBoardMutation,
  useDeleteBoardMutation,
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useListBoardsQuery,
  useListSprintsQuery,
  useUpdateBoardMutation,
  type BoardDto,
  type SprintDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel, sprintStatusLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const boardSchema = z
  .object({
    name: z.string().trim().min(1, 'Введите название доски').max(200, 'Не более 200 символов'),
    filterType: z.enum(['all', 'epic', 'sprint']),
    filterEpicId: z.string(),
    filterSprintId: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.filterType === 'epic' && !values.filterEpicId) {
      ctx.addIssue({ code: 'custom', path: ['filterEpicId'], message: 'Выберите эпик' });
    }
    if (values.filterType === 'sprint' && !values.filterSprintId) {
      ctx.addIssue({ code: 'custom', path: ['filterSprintId'], message: 'Выберите спринт' });
    }
  });

type BoardValues = z.infer<typeof boardSchema>;

function boardFilterText(board: BoardDto): string {
  if (board.filterType === 'epic') return `эпик «${board.filterEpicTitle ?? '-'}»`;
  if (board.filterType === 'sprint') {
    return `спринт «${board.filterSprintName ?? '-'}»${board.filterSprintStatus ? ` (${sprintStatusLabel(board.filterSprintStatus).toLowerCase()})` : ''}`;
  }
  return 'все задачи проекта';
}

function BoardFormModal({
  projectId,
  board,
  epics,
  sprints,
  onClose,
}: {
  projectId: string;
  board?: BoardDto;
  epics: { id: string; title: string }[];
  sprints: SprintDto[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createBoard, { isLoading: isCreating }] = useCreateBoardMutation();
  const [updateBoard, { isLoading: isUpdating }] = useUpdateBoardMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const isLoading = isCreating || isUpdating;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    setError,
    formState: { errors },
  } = useForm<BoardValues>({
    resolver: zodResolver(boardSchema),
    defaultValues: {
      name: board?.name ?? '',
      filterType: board?.filterType ?? 'all',
      filterEpicId: board?.filterEpicId ?? '',
      filterSprintId: board?.filterSprintId ?? '',
    },
  });
  const filterType = useWatch({ control, name: 'filterType' });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const dto = {
      name: values.name,
      filterType: values.filterType,
      filterEpicId: values.filterType === 'epic' ? values.filterEpicId : null,
      filterSprintId: values.filterType === 'sprint' ? values.filterSprintId : null,
    };
    try {
      if (board) {
        await updateBoard({ boardId: board.id, updateBoardDto: dto }).unwrap();
        toast.notify('Доска сохранена', 'success');
      } else {
        await createBoard({ projectId, createBoardDto: dto }).unwrap();
        toast.notify('Доска создана', 'success');
      }
      await invalidateAllData(dispatch);
      onClose();
    } catch (error) {
      if (
        !applyServerFieldErrors(error, setError, ['name', 'filterType', 'filterEpicId', 'filterSprintId'])
      ) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title={board ? 'Изменить доску' : 'Новая доска'} onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">
          Доска показывает задачи по выбранному фильтру. Отдельно помещать задачи на доску не нужно, удаление доски задачи не
          удаляет.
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
        <label>
          Фильтр
          <select
            {...register('filterType', {
              onChange: (event) => {
                const next = event.target.value as BoardValues['filterType'];
                if (next === 'epic') setValue('filterEpicId', epics[0]?.id ?? '');
                if (next === 'sprint') setValue('filterSprintId', sprints[0]?.id ?? '');
              },
            })}
          >
            <option value="all">Все задачи проекта</option>
            <option value="epic">Задачи одного эпика</option>
            <option value="sprint">Задачи одного спринта</option>
          </select>
        </label>
        {filterType === 'epic' ? (
          <label>
            Эпик
            <select aria-invalid={Boolean(errors.filterEpicId)} {...register('filterEpicId')}>
              <option value="">Выберите эпик</option>
              {epics.map((epic) => (
                <option key={epic.id} value={epic.id}>
                  {epic.title}
                </option>
              ))}
            </select>
            {epics.length === 0 ? <span className="note">В проекте пока нет эпиков.</span> : null}
            {errors.filterEpicId ? <span className="field-error">{errors.filterEpicId.message}</span> : null}
          </label>
        ) : null}
        {filterType === 'sprint' ? (
          <label>
            Спринт
            <select aria-invalid={Boolean(errors.filterSprintId)} {...register('filterSprintId')}>
              <option value="">Выберите спринт</option>
              {sprints.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.name} · {sprintStatusLabel(sprint.status).toLowerCase()}
                </option>
              ))}
            </select>
            {sprints.length === 0 ? (
              <span className="note">
                В проекте пока нет спринтов. <Link to={`/projects/${projectId}/sprints`}>Создать спринт</Link>
              </span>
            ) : null}
            {errors.filterSprintId ? <span className="field-error">{errors.filterSprintId.message}</span> : null}
          </label>
        ) : null}
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Сохраняем…' : board ? 'Сохранить' : 'Создать доску'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BoardsPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const boardsQuery = useListBoardsQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });
  const sprintsQuery = useListSprintsQuery({ projectId }, { skip: !projectId });

  const [deleteBoard, { isLoading: isDeletingBoard }] = useDeleteBoardMutation();

  const [boardModal, setBoardModal] = useState<{ kind: 'create' } | { kind: 'edit'; board: BoardDto } | null>(null);
  const [deleteBoardTarget, setDeleteBoardTarget] = useState<BoardDto | null>(null);

  const project = projectQuery.data;
  const boards = boardsQuery.data ?? [];
  const epics = (treeQuery.data?.epics ?? []).map((epic) => ({ id: epic.id, title: epic.title }));
  const sprints = sprintsQuery.data ?? [];

  usePageTitle(project ? `Доски - ${project.name}` : 'Доски');

  const confirmDeleteBoard = async () => {
    if (!deleteBoardTarget) return;
    try {
      await deleteBoard({ boardId: deleteBoardTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Доска «${deleteBoardTarget.name}» удалена. Задачи сохранены.`, 'success');
      setDeleteBoardTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Доски</h1>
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
        <h1 className="title ts-title">Доски</h1>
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
  const listsLoading = boardsQuery.isLoading;

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Доски</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>{countLabel(boards.length, 'доска', 'доски', 'досок')}</span>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Открыть его может владелец в разделе «Участники».</p>
        ) : null}
        <p className="note">
          Доска показывает задачи по фильтру. Одну задачу не нужно отдельно класть на доску. Удаление доски задачи не удаляет.
        </p>

        {listsLoading ? (
          <div className="state-box" role="status">
            Загрузка досок…
          </div>
        ) : (
          <>
            <div className="toolbar toolbar-between">
              <h2 className="ts-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                Доски проекта
              </h2>
              {!readOnly ? (
                <button type="button" className="ts-button-save" onClick={() => setBoardModal({ kind: 'create' })}>
                  Новая доска
                </button>
              ) : null}
            </div>
            {boardsQuery.isError ? (
              <p className="alert error" role="alert">
                {getErrorMessage(boardsQuery.error)}
              </p>
            ) : boards.length === 0 ? (
              <div className="state-box">
                <h2>Досок пока нет</h2>
                <p>Создайте доску с фильтром «все задачи проекта», по эпику или по спринту. Задачи при этом не создаются и не удаляются.</p>
                {!readOnly ? (
                  <div className="actions">
                    <button type="button" className="quiet" onClick={() => setBoardModal({ kind: 'create' })}>
                      Создать первую доску
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <ul className="list">
                {boards.map((board) => (
                  <li key={board.id}>
                    <div className="row">
                      <Link className="row-link" to={`/projects/${project.id}/boards/${board.id}`}>
                        <span>
                          <strong>{board.name}</strong>
                          <span className="meta">
                            Фильтр: {boardFilterText(board)} · {countLabel(board.taskCount, 'задача', 'задачи', 'задач')}
                          </span>
                        </span>
                        <span className="meta">Открыть</span>
                      </Link>
                      {!readOnly ? (
                        <div className="actions">
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => setBoardModal({ kind: 'edit', board })}
                          >
                            Изменить
                          </button>
                          <button
                            type="button"
                            className="quiet danger"
                            onClick={() => setDeleteBoardTarget(board)}
                          >
                            Удалить
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {boardModal ? (
        <BoardFormModal
          projectId={project.id}
          board={boardModal.kind === 'edit' ? boardModal.board : undefined}
          epics={epics}
          sprints={sprints}
          onClose={() => setBoardModal(null)}
        />
      ) : null}
      {deleteBoardTarget ? (
        <ConfirmDialog
          title="Удалить доску?"
          confirmLabel="Удалить доску"
          busy={isDeletingBoard}
          onClose={() => setDeleteBoardTarget(null)}
          onConfirm={() => void confirmDeleteBoard()}
        >
          <p>Доска «{deleteBoardTarget.name}» будет удалена. Задачи проекта и другие доски сохранятся.</p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
