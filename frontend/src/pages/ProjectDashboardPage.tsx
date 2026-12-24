import { Link, useParams } from 'react-router';
import {
  useGetProjectQuery,
  useGetProjectTreeQuery,
  useListBoardsQuery,
  useListSprintsQuery,
  useListStatusesQuery,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ProjectNav } from '../components/ProjectNav';
import { countLabel, formatDate, formatDateRange, formatDateTime } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';

export function ProjectDashboardPage() {
  const { projectId = '' } = useParams();
  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const treeQuery = useGetProjectTreeQuery({ projectId }, { skip: !projectId });
  const sprintsQuery = useListSprintsQuery({ projectId }, { skip: !projectId });
  const boardsQuery = useListBoardsQuery({ projectId }, { skip: !projectId });
  const statusesQuery = useListStatusesQuery({ projectId }, { skip: !projectId });

  const project = projectQuery.data;
  usePageTitle(project ? `${project.name} - Дашборд` : 'Дашборд');

  if (projectQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Проект</h1>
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
        <h1 className="title ts-title">Проект</h1>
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
  const epics = treeQuery.data?.epics ?? [];
  const stories = epics.flatMap((epic) => epic.stories);
  const tasks = stories.flatMap((story) => story.tasks);
  const doneTasks = tasks.filter((task) => task.statusSystemKey === 'done');
  const blockedTasks = tasks.filter((task) => task.blocked);
  const unassignedTasks = tasks.filter((task) => !task.assignee);
  const totalTasks = tasks.length;
  const progress = totalTasks === 0 ? 0 : Math.round((doneTasks.length / totalTasks) * 100);

  const sprints = sprintsQuery.data ?? [];
  const boards = boardsQuery.data ?? [];
  const statuses = [...(statusesQuery.data ?? [])].sort((a, b) => a.position - b.position);
  const activeSprint = sprints.find((sprint) => sprint.status === 'active');
  const plannedSprintsCount = sprints.filter((sprint) => sprint.status === 'planned').length;
  const completedSprintsCount = sprints.filter((sprint) => sprint.status === 'completed').length;

  const recentTasks = [...tasks]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);

  const metricsLoading = treeQuery.isLoading || sprintsQuery.isLoading || boardsQuery.isLoading || statusesQuery.isLoading;
  const metricsError = treeQuery.error ?? sprintsQuery.error ?? boardsQuery.error ?? statusesQuery.error;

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

        {project.description ? (
          <p className="note dash-desc">{project.description}</p>
        ) : (
          <p className="note">Описание проекта не заполнено. Создан {formatDate(project.createdAt)}.</p>
        )}

        {metricsLoading ? (
          <div className="state-box" role="status">
            Загрузка метрик проекта…
          </div>
        ) : metricsError ? (
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить метрики проекта</h2>
            <p>{getErrorMessage(metricsError)}</p>
            <div className="actions">
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  void treeQuery.refetch();
                  void sprintsQuery.refetch();
                  void boardsQuery.refetch();
                  void statusesQuery.refetch();
                }}
              >
                Повторить
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="dash-metrics" aria-label="Основные метрики проекта">
              <div className="dash-metric">
                <span className="dash-metric-label">Прогресс</span>
                <strong className="dash-metric-value">{progress}%</strong>
                <span className="dash-metric-hint">
                  {countLabel(doneTasks.length, 'задача выполнена', 'задачи выполнены', 'задач выполнено')} из{' '}
                  {countLabel(totalTasks, 'задачи', 'задач', 'задач')}
                </span>
                <span className="dash-progress" aria-hidden="true">
                  <span style={{ width: `${progress}%` }} />
                </span>
              </div>
              <Link className="dash-metric" to={`/projects/${project.id}/epics`}>
                <span className="dash-metric-label">Задачи</span>
                <strong className="dash-metric-value">{totalTasks}</strong>
                <span className="dash-metric-hint">
                  {doneTasks.length} выполнено · {totalTasks - doneTasks.length} осталось
                </span>
              </Link>
              <Link className="dash-metric" to={`/projects/${project.id}/epics`}>
                <span className="dash-metric-label">Эпики / истории</span>
                <strong className="dash-metric-value">
                  {epics.length} / {stories.length}
                </strong>
                <span className="dash-metric-hint">
                  {countLabel(epics.length, 'эпик', 'эпика', 'эпиков')} · {countLabel(stories.length, 'история', 'истории', 'историй')}
                </span>
              </Link>
              <Link className="dash-metric" to={`/projects/${project.id}/sprints`}>
                <span className="dash-metric-label">Спринты</span>
                <strong className="dash-metric-value">{sprints.length}</strong>
                <span className="dash-metric-hint">
                  {activeSprint ? `Активный: ${activeSprint.name}` : 'Активного спринта нет'}
                </span>
              </Link>
              <Link className="dash-metric" to={`/projects/${project.id}/boards`}>
                <span className="dash-metric-label">Доски</span>
                <strong className="dash-metric-value">{boards.length}</strong>
                <span className="dash-metric-hint">
                  {boards.length === 0 ? 'Досок пока нет' : boards.map((board) => board.name).join(', ')}
                </span>
              </Link>
              <Link className="dash-metric" to={`/projects/${project.id}/members`}>
                <span className="dash-metric-label">Участники</span>
                <strong className="dash-metric-value">{project.membersCount}</strong>
                <span className="dash-metric-hint">Владелец: {project.ownerEmail}</span>
              </Link>
              <Link
                className={blockedTasks.length > 0 ? 'dash-metric is-warn' : 'dash-metric'}
                to={`/projects/${project.id}/epics`}
              >
                <span className="dash-metric-label">Заблокировано</span>
                <strong className="dash-metric-value">{blockedTasks.length}</strong>
                <span className="dash-metric-hint">Ждут выполнения предшественников</span>
              </Link>
              <Link
                className={unassignedTasks.length > 0 ? 'dash-metric is-warn' : 'dash-metric'}
                to={`/projects/${project.id}/epics`}
              >
                <span className="dash-metric-label">Без исполнителя</span>
                <strong className="dash-metric-value">{unassignedTasks.length}</strong>
                <span className="dash-metric-hint">Задачи, которым нужен ответственный</span>
              </Link>
            </div>

            <div className="dash-columns">
              <section className="panel" aria-labelledby="dash-statuses-title">
                <div className="dash-panel-head">
                  <h2 id="dash-statuses-title">Задачи по статусам</h2>
                  <Link to={`/projects/${project.id}/boards`}>Доски</Link>
                </div>
                {totalTasks === 0 ? (
                  <p className="note">
                    Задач пока нет. <Link to={`/projects/${project.id}/epics`}>Перейти к эпикам</Link>
                  </p>
                ) : (
                  <ul className="dash-status-list">
                    {statuses.map((status) => {
                      const count = tasks.filter((task) => task.statusId === status.id).length;
                      const share = totalTasks === 0 ? 0 : Math.round((count / totalTasks) * 100);
                      return (
                        <li className="dash-status-row" key={status.id}>
                          <div className="dash-status-top">
                            <span>{status.name}</span>
                            <span>
                              {count} · {share}%
                            </span>
                          </div>
                          <span className="dash-status-bar" aria-hidden="true">
                            <span
                              className={status.systemKey === 'done' ? 'is-done' : undefined}
                              style={{ width: `${share}%` }}
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="panel" aria-labelledby="dash-sprint-title">
                <div className="dash-panel-head">
                  <h2 id="dash-sprint-title">Спринты</h2>
                  <Link to={`/projects/${project.id}/sprints`}>Все спринты</Link>
                </div>
                {sprints.length === 0 ? (
                  <p className="note">Спринтов пока нет.</p>
                ) : (
                  <dl className="facts">
                    <div>
                      <dt>Активный спринт</dt>
                      <dd>
                        {activeSprint ? (
                          <>
                            <strong>{activeSprint.name}</strong>
                            <span className="note">
                              {' '}
                              · {formatDateRange(activeSprint.startDate, activeSprint.endDate)} ·{' '}
                              {countLabel(activeSprint.storyCount, 'история', 'истории', 'историй')}
                            </span>
                          </>
                        ) : (
                          'Нет'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Состав спринтов</dt>
                      <dd>
                        {plannedSprintsCount} запланировано · {activeSprint ? 1 : 0} активный · {completedSprintsCount} завершено
                      </dd>
                    </div>
                  </dl>
                )}
              </section>
            </div>

            <div className="dash-columns">
              <section className="panel" aria-labelledby="dash-attention-title">
                <div className="dash-panel-head">
                  <h2 id="dash-attention-title">Требуют внимания</h2>
                  <Link to={`/projects/${project.id}/epics`}>К эпикам</Link>
                </div>
                {blockedTasks.length === 0 && unassignedTasks.length === 0 ? (
                  <p className="note">Заблокированных задач и задач без исполнителя нет.</p>
                ) : (
                  <>
                    {blockedTasks.length > 0 ? (
                      <div className="dash-attention-group">
                        <h3 className="dash-subhead">Заблокировано: {blockedTasks.length}</h3>
                        <ul className="dash-task-list">
                          {blockedTasks.slice(0, 5).map((task) => (
                            <li key={task.id}>
                              <Link to={`/projects/${project.id}/tasks/${task.id}`}>
                                <strong>{task.title}</strong>
                                <span className="meta">
                                  {task.statusName} · ждёт: {task.blockedBy.map((item) => item.title).join(', ')}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                        {blockedTasks.length > 5 ? <p className="note">И ещё {blockedTasks.length - 5}.</p> : null}
                      </div>
                    ) : null}
                    {unassignedTasks.length > 0 ? (
                      <div className="dash-attention-group">
                        <h3 className="dash-subhead">Без исполнителя: {unassignedTasks.length}</h3>
                        <ul className="dash-task-list">
                          {unassignedTasks.slice(0, 5).map((task) => (
                            <li key={task.id}>
                              <Link to={`/projects/${project.id}/tasks/${task.id}`}>
                                <strong>{task.title}</strong>
                                <span className="meta">{task.statusName}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                        {unassignedTasks.length > 5 ? <p className="note">И ещё {unassignedTasks.length - 5}.</p> : null}
                      </div>
                    ) : null}
                  </>
                )}
              </section>

              <section className="panel" aria-labelledby="dash-recent-title">
                <div className="dash-panel-head">
                  <h2 id="dash-recent-title">Последние задачи</h2>
                  <Link to={`/projects/${project.id}/epics`}>Все задачи</Link>
                </div>
                {recentTasks.length === 0 ? (
                  <p className="note">Задач пока нет.</p>
                ) : (
                  <ul className="dash-task-list">
                    {recentTasks.map((task) => (
                      <li key={task.id}>
                        <Link to={`/projects/${project.id}/tasks/${task.id}`}>
                          <strong>{task.title}</strong>
                          <span className="meta">
                            {task.statusName}
                            {task.assignee ? ` · ${task.assignee.name}` : ' · нет исполнителя'}
                            {task.blocked ? ' · заблокирована' : ''} · изменена {formatDateTime(task.updatedAt)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
