import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import { useCreateProjectMutation, useListProjectsQuery } from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { Modal } from '../components/Modal';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

const createSchema = z.object({
  name: z.string().trim().min(1, 'Введите название проекта').max(200, 'Не более 200 символов'),
  description: z.string().max(5000, 'Не более 5000 символов'),
});

type CreateValues = z.infer<typeof createSchema>;

function CreateProjectModal({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const [createProject, { isLoading: isCreating }] = useCreateProjectMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '', description: '' },
  });

  const handleCreate = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createProject({
        createProjectDto: { name: values.name, description: values.description || undefined },
      }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Проект «${created.name}» создан`, 'success');
      navigate(`/projects/${created.id}`);
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name', 'description'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title="Новый проект" onClose={onClose}>
      <form className="form" onSubmit={handleCreate} noValidate>
        <p className="note">Название обязательно. Описание можно не заполнять. Досок в новом проекте нет.</p>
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
          Описание
          <textarea aria-invalid={Boolean(errors.description)} {...register('description')} />
          {errors.description ? <span className="field-error">{errors.description.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isCreating}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isCreating}>
            {isCreating ? 'Создаём…' : 'Создать проект'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ProjectsPage() {
  usePageTitle('Проекты');
  const [searchParams, setSearchParams] = useSearchParams();
  const projectsQuery = useListProjectsQuery();

  const projects = projectsQuery.data ?? [];
  const sortedProjects = [...projects].sort((a, b) => Number(a.isClosed) - Number(b.isClosed));
  const createOpen = searchParams.get('create') === '1';
  const openCreate = () => setSearchParams({ create: '1' });
  const closeCreate = () => setSearchParams({}, { replace: true });

  return (
    <main id="work" className="ts-switchboard">
      <div className="page-head">
        <h1 className="title ts-title">Проекты</h1>
        <button type="button" className="ts-button-save" onClick={openCreate}>
          Создать проект
        </button>
      </div>
      <div className="scope">
        <span>{countLabel(projects.length, 'проект', 'проекта', 'проектов')}</span>
      </div>
      <div className="work">
        <p className="note">Показаны только проекты, где вы участник или владелец.</p>

        {projectsQuery.isLoading ? (
          <div className="state-box" role="status">
            Загрузка проектов…
          </div>
        ) : projectsQuery.isError ? (
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить проекты</h2>
            <p>{getErrorMessage(projectsQuery.error)}</p>
            <div className="actions">
              <button type="button" className="quiet" onClick={() => void projectsQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div className="state-box">
            <h2>Проектов пока нет</h2>
            <p>Нажмите «Создать проект», чтобы создать первый. Новый проект создаётся без досок, но со статусами «Новая», «В работе», «На проверке» и «Выполнена».</p>
          </div>
        ) : (
          <ul className="list">
            {sortedProjects.map((project) => (
              <li key={project.id}>
                <Link className={project.isClosed ? 'row is-closed' : 'row'} to={`/projects/${project.id}`}>
                  <span>
                    <strong>{project.name}</strong>
                    <span className="meta">
                      {project.isOwner ? 'Владелец' : 'Участник'} · {project.isClosed ? 'закрыт · только просмотр' : 'открыт'} ·{' '}
                      {countLabel(project.epicsCount, 'эпик', 'эпика', 'эпиков')}, {countLabel(project.tasksCount, 'задача', 'задачи', 'задач')},{' '}
                      {project.doneTasksCount > 0
                        ? `${project.doneTasksCount} ${project.doneTasksCount === 1 ? 'выполнена' : 'выполнено'}`
                        : 'ни одна не выполнена'}
                    </span>
                  </span>
                  <span className="meta">Открыть</span>
                </Link>
              </li>
            ))}
          </ul>
        )}

      </div>
      {createOpen ? <CreateProjectModal onClose={closeCreate} /> : null}
    </main>
  );
}
