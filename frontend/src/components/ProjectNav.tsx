import { NavLink } from 'react-router';

export function ProjectNav({ projectId }: { projectId: string }) {
  return (
    <nav className="tools" aria-label="Разделы проекта">
      <NavLink to={`/projects/${projectId}`} end>
        Дашборд
      </NavLink>
      <NavLink to={`/projects/${projectId}/epics`}>Эпики</NavLink>
      <NavLink to={`/projects/${projectId}/backlog`}>Бэклог</NavLink>
      <NavLink to={`/projects/${projectId}/boards`}>Доски</NavLink>
      <NavLink to={`/projects/${projectId}/sprints`}>Спринты</NavLink>
      <NavLink to={`/projects/${projectId}/members`}>Участники</NavLink>
      <NavLink to={`/projects/${projectId}/settings`}>Настройки</NavLink>
    </nav>
  );
}
