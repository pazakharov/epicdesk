import { useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { taskBoardApi, useListBoardsQuery, useListProjectsQuery, useLogoutMutation } from '../api/generated/api';
import { authActions } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

type NavIconName = 'projects' | 'invitations' | 'agents' | 'help';

function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'projects' ? (
        <>
          <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
        </>
      ) : name === 'invitations' ? (
        <>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
          <path d="m4.5 7 7.5 6 7.5-6" />
        </>
      ) : name === 'agents' ? (
        <>
          <rect x="4" y="8" width="16" height="11" rx="3" />
          <path d="M12 8V5" />
          <circle cx="12" cy="4" r="1" fill="currentColor" stroke="none" />
          <path d="M9 12.5v1.5M15 12.5v1.5M9.5 16.5h5" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M9.6 9.5a2.6 2.6 0 1 1 4 2.2c-.9.6-1.6 1.1-1.6 2.3" />
          <circle cx="12" cy="17.1" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

function pageTitle(pathname: string): string {
  if (pathname === '/projects') return 'Проекты';
  if (pathname === '/invitations') return 'Приглашения';
  if (pathname === '/agents') return 'Агенты и токены';
  if (pathname === '/help') return 'Помощь';
  if (pathname.startsWith('/agents/tokens/issued')) return 'Токен выпущен';
  if (/^\/projects\/[^/]+\/epics$/.test(pathname)) return 'Эпики';
  if (/^\/projects\/[^/]+\/backlog$/.test(pathname)) return 'Бэклог';
  if (/^\/projects\/[^/]+\/boards\/[^/]+$/.test(pathname)) return 'Доска';
  if (/^\/projects\/[^/]+\/boards$/.test(pathname)) return 'Доски';
  if (/^\/projects\/[^/]+\/tasks\/[^/]+$/.test(pathname)) return 'Задача';
  if (/^\/projects\/[^/]+\/sprints$/.test(pathname)) return 'Спринты';
  if (/^\/projects\/[^/]+\/members$/.test(pathname)) return 'Участники';
  if (/^\/projects\/[^/]+\/settings$/.test(pathname)) return 'Настройки';
  if (/^\/projects\/[^/]+$/.test(pathname)) return 'Дашборд';
  return 'Задачи';
}

function SidebarProject({
  project,
  currentProjectId,
  currentBoardProjectId,
  currentBoardId,
}: {
  project: { id: string; name: string };
  currentProjectId: string | null;
  currentBoardProjectId: string | null;
  currentBoardId: string | null;
}) {
  const { data: boards = [] } = useListBoardsQuery({ projectId: project.id });

  return (
    <div className="rail-project">
      <Link
        className="project"
        to={`/projects/${project.id}`}
        aria-current={project.id === currentProjectId ? 'page' : undefined}
      >
        {project.name}
      </Link>
      {boards.length > 0 ? (
        <div className="project-boards" aria-label={`Доски проекта «${project.name}»`}>
          {boards.map((board) => (
            <Link
              key={board.id}
              className="board-link"
              to={`/projects/${project.id}/boards/${board.id}`}
              aria-current={
                project.id === currentBoardProjectId && board.id === currentBoardId ? 'page' : undefined
              }
            >
              {board.name}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const user = useAppSelector((state) => state.auth.user);
  const { data: projects = [] } = useListProjectsQuery();
  const openProjects = projects.filter((project) => !project.isClosed);
  const [logout] = useLogoutMutation();

  const projectMatch = /^\/projects\/([^/]+)/.exec(location.pathname);
  const currentProjectId = projectMatch?.[1] ?? null;
  const boardMatch = /^\/projects\/([^/]+)\/boards\/([^/]+)/.exec(location.pathname);
  const currentBoardProjectId = boardMatch?.[1] ?? null;
  const currentBoardId = boardMatch?.[2] ?? null;
  const title = pageTitle(location.pathname);

  const closeMenu = () => {
    if (menuRef.current) menuRef.current.open = false;
  };

  const handleLogout = () => {
    closeMenu();
    void (async () => {
      try {
        await logout().unwrap();
      } catch {
        // Локальная сессия очищается, даже если refresh-cookie уже отсутствовала.
      }
      dispatch(authActions.markGuest());
      dispatch(taskBoardApi.util.resetApiState());
      navigate('/login', { replace: true });
    })();
  };

  return (
    <div className="app">
      <a className="skip" href="#work">
        К содержанию
      </a>
      <aside className="rail">
        <Link className="brand" to="/projects">
          Задачи
        </Link>
        <nav aria-label="Основная навигация">
          <div className="nav-row">
            <NavLink className="item" to="/projects" end>
              <NavIcon name="projects" />
              <span>Проекты</span>
            </NavLink>
            <Link className="item-add" to="/projects?create=1" aria-label="Новый проект" title="Новый проект">
              +
            </Link>
          </div>
          <NavLink className="item" to="/invitations">
            <NavIcon name="invitations" />
            <span>Приглашения</span>
          </NavLink>
          <NavLink className="item" to="/agents">
            <NavIcon name="agents" />
            <span>Агенты и токены</span>
          </NavLink>
          <NavLink className="item" to="/help">
            <NavIcon name="help" />
            <span>Помощь</span>
          </NavLink>
        </nav>
        <div className="group" aria-label="Ваши проекты">
          <p className="group-name">Ваши проекты</p>
          {openProjects.length === 0 ? (
            <span className="note">Нет открытых проектов</span>
          ) : (
            openProjects.map((project) => (
              <SidebarProject
                key={project.id}
                project={project}
                currentProjectId={currentProjectId}
                currentBoardProjectId={currentBoardProjectId}
                currentBoardId={currentBoardId}
              />
            ))
          )}
        </div>
        <p className="who">
          <span>{user?.email ?? ''}</span>
          <button type="button" className="link-button" onClick={handleLogout}>
            Выйти
          </button>
        </p>
      </aside>

      <div className="stage">
        <header className="top">
          <details className="menu" ref={menuRef}>
            <summary>Меню</summary>
            <div className="menu-panel">
              <Link to="/projects" onClick={closeMenu}>
                <NavIcon name="projects" />
                <span>Проекты</span>
              </Link>
              <Link to="/invitations" onClick={closeMenu}>
                <NavIcon name="invitations" />
                <span>Приглашения</span>
              </Link>
              {currentProjectId ? (
                <>
                  <Link to={`/projects/${currentProjectId}`} onClick={closeMenu}>
                    Дашборд
                  </Link>
                  <Link to={`/projects/${currentProjectId}/epics`} onClick={closeMenu}>
                    Эпики
                  </Link>
                  <Link to={`/projects/${currentProjectId}/backlog`} onClick={closeMenu}>
                    Бэклог
                  </Link>
                  <Link to={`/projects/${currentProjectId}/boards`} onClick={closeMenu}>
                    Доски
                  </Link>
                  <Link to={`/projects/${currentProjectId}/sprints`} onClick={closeMenu}>
                    Спринты
                  </Link>
                  <Link to={`/projects/${currentProjectId}/members`} onClick={closeMenu}>
                    Участники
                  </Link>
                  <Link to={`/projects/${currentProjectId}/settings`} onClick={closeMenu}>
                    Настройки
                  </Link>
                </>
              ) : null}
              <Link to="/agents" onClick={closeMenu}>
                <NavIcon name="agents" />
                <span>Агенты и токены</span>
              </Link>
              <Link to="/help" onClick={closeMenu}>
                <NavIcon name="help" />
                <span>Помощь</span>
              </Link>
              <a
                href="#logout"
                onClick={(event) => {
                  event.preventDefault();
                  handleLogout();
                }}
              >
                Выйти
              </a>
            </div>
          </details>
          <span>{title}</span>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
