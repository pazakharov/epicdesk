import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useCreateEpicMutation,
  useDeleteEpicMutation,
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useUpdateEpicMutation,
  type EpicNodeDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

type ModalState = { kind: 'epic-create' } | { kind: 'epic-edit'; epic: EpicNodeDto } | null;

const epicSchema = z.object({
  title: z.string().trim().min(1, 'Введите название эпика').max(300, 'Не более 300 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
});
type EpicValues = z.infer<typeof epicSchema>;

function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="alert error" role="alert">
      {children}
    </p>
  );
}

function EpicFormModal({
  projectId,
  epic,
  onClose,
}: {
  projectId: string;
  epic?: EpicNodeDto;
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createEpic, { isLoading: isCreating }] = useCreateEpicMutation();
  const [updateEpic, { isLoading: isUpdating }] = useUpdateEpicMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const isLoading = isCreating || isUpdating;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<EpicValues>({
    resolver: zodResolver(epicSchema),
    defaultValues: { title: epic?.title ?? '', description: epic?.description ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (epic) {
        await updateEpic({ epicId: epic.id, updateEpicDto: values }).unwrap();
        toast.notify('Эпик сохранён', 'success');
      } else {
        await createEpic({ projectId, createEpicDto: values }).unwrap();
        toast.notify('Эпик создан', 'success');
      }
      await invalidateAllData(dispatch);
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['title', 'description'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title={epic ? 'Изменить эпик' : 'Новый эпик'} onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <FormError>{serverError}</FormError>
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
            {isLoading ? 'Сохраняем…' : epic ? 'Сохранить' : 'Создать эпик'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });
  const [deleteEpic, { isLoading: isDeleting }] = useDeleteEpicMutation();

  const [modal, setModal] = useState<ModalState>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const project = projectQuery.data;
  const epics = useMemo(() => treeQuery.data?.epics ?? [], [treeQuery.data]);

  usePageTitle(project ? `Эпики - ${project.name}` : 'Эпики');

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteEpic({ epicId: deleteTarget.id }).unwrap();
      toast.notify(`Эпик «${deleteTarget.title}» удалён`, 'success');
      await invalidateAllData(dispatch);
      setDeleteTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Эпики</h1>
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
        <h1 className="title ts-title">Эпики</h1>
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

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">{project.name}</h1>
      <div className="scope">
        <span>
          {project.isOwner ? 'Владелец' : 'Участник'} · {readOnly ? 'закрыт' : 'открыт'}
        </span>
        <Link to={`/projects/${project.id}/members`}>Участники</Link>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">Проект закрыт и доступен только для просмотра. Открыть его может владелец в разделе «Участники».</p>
        ) : null}
        <p className="note">
          Эпик объединяет истории проекта. Истории и их задачи доступны в бэклоге, на досках и на дашборде.
        </p>

        <div className="toolbar toolbar-between">
          <h2 className="ts-title" style={{ margin: 0, fontSize: '1.05rem' }}>
            Эпики проекта
          </h2>
          {!readOnly ? (
            <button type="button" className="ts-button-save" onClick={() => setModal({ kind: 'epic-create' })}>
              Создать эпик
            </button>
          ) : null}
        </div>

        {treeQuery.isLoading ? (
          <div className="state-box" role="status">
            Загрузка эпиков…
          </div>
        ) : treeQuery.isError ? (
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить список эпиков</h2>
            <p>{getErrorMessage(treeQuery.error)}</p>
            <div className="actions">
              <button type="button" className="quiet" onClick={() => void treeQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        ) : epics.length === 0 ? (
          <div className="state-box">
            <h2>В проекте пока нет эпиков</h2>
            <p>Нажмите «Создать эпик», чтобы добавить первый эпик.</p>
          </div>
        ) : (
          <div className="tree">
            {epics.map((epic) => (
              <article className="epic" key={epic.id}>
                <div className="tree-head">
                  <div className="grow">
                    <h2>{epic.title}</h2>
                    {epic.description ? <p className="note">{epic.description}</p> : null}
                  </div>
                  {!readOnly ? (
                    <div className="actions">
                      <button type="button" className="quiet" onClick={() => setModal({ kind: 'epic-edit', epic })}>
                        Изменить
                      </button>
                      {epic.stories.length === 0 ? (
                        <button
                          type="button"
                          className="quiet danger"
                          onClick={() => setDeleteTarget({ id: epic.id, title: epic.title })}
                        >
                          Удалить
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {modal?.kind === 'epic-create' ? (
        <EpicFormModal projectId={project.id} onClose={() => setModal(null)} />
      ) : null}
      {modal?.kind === 'epic-edit' ? (
        <EpicFormModal projectId={project.id} epic={modal.epic} onClose={() => setModal(null)} />
      ) : null}
      {deleteTarget ? (
        <ConfirmDialog
          title="Удалить эпик?"
          confirmLabel="Удалить"
          busy={isDeleting}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        >
          <p>Эпик «{deleteTarget.title}» будет удалён. В нём нет историй.</p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
