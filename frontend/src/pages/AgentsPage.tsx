import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useCreateAgentMutation,
  useDeleteAgentMutation,
  useIssueAgentTokenMutation,
  useListAgentTokensQuery,
  useListAgentsQuery,
  useListProjectsQuery,
  useRenameAgentMutation,
  useRevokeAgentTokenMutation,
  type AgentDto,
  type AgentTokenDto,
  type ProjectDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel, formatDate } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { issuedTokenActions } from '../store/issuedTokenSlice';
import { useAppDispatch } from '../store/hooks';

const agentNameSchema = z.object({
  name: z.string().trim().min(1, 'Введите имя агента').max(120, 'Не более 120 символов'),
});
type AgentNameValues = z.infer<typeof agentNameSchema>;

const issueTokenSchema = z.object({
  title: z.string().trim().min(1, 'Введите название токена').max(160, 'Не более 160 символов'),
  agentId: z.string().min(1, 'Выберите агента'),
  projectIds: z.array(z.string()).min(1, 'Выберите хотя бы один проект'),
  hasExtraPermission: z.boolean(),
});
type IssueTokenValues = z.infer<typeof issueTokenSchema>;

type AgentsTab = 'agents' | 'tokens';

function AgentRenameModal({ agent, onClose }: { agent: AgentDto; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [renameAgent, { isLoading }] = useRenameAgentMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AgentNameValues>({
    resolver: zodResolver(agentNameSchema),
    defaultValues: { name: agent.name },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await renameAgent({ agentId: agent.id, agentNameDto: values }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify('Имя агента изменено', 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title="Переименовать агента" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Имя агента
          <input autoFocus aria-invalid={Boolean(errors.name)} {...register('name')} />
          {errors.name ? <span className="field-error">{errors.name.message}</span> : null}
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

function CreateAgentModal({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [createAgent, { isLoading }] = useCreateAgentMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<AgentNameValues>({
    resolver: zodResolver(agentNameSchema),
    defaultValues: { name: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const created = await createAgent({ agentNameDto: values }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Агент «${created.name}» создан`, 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['name'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title="Новый агент" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Имя агента
          <input autoFocus aria-invalid={Boolean(errors.name)} {...register('name')} />
          {errors.name ? <span className="field-error">{errors.name.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Создаём…' : 'Создать агента'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function IssueTokenModal({
  agents,
  projects,
  onClose,
}: {
  agents: AgentDto[];
  projects: ProjectDto[];
  onClose: () => void;
}) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [issueToken, { isLoading }] = useIssueAgentTokenMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<IssueTokenValues>({
    resolver: zodResolver(issueTokenSchema),
    defaultValues: { title: '', agentId: '', projectIds: [], hasExtraPermission: false },
  });

  const openProjects = projects.filter((project) => !project.isClosed);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const issued = await issueToken({ issueAgentTokenDto: values }).unwrap();
      dispatch(issuedTokenActions.issuedTokenSet(issued));
      await invalidateAllData(dispatch);
      onClose();
      navigate('/agents/tokens/issued');
    } catch (error) {
      if (
        !applyServerFieldErrors(error, setError, ['title', 'agentId', 'projectIds', 'hasExtraPermission'])
      ) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <Modal title="Выпустить токен" onClose={onClose} wide>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">
          Дополнительное разрешение задаётся при выпуске и позже не меняется. Чтобы изменить права, отзовите токен и
          выпустите новый. В токен можно включить только проекты, где вы владелец или участник.
        </p>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        {agents.length === 0 || openProjects.length === 0 ? (
          <p className="alert info">
            {agents.length === 0 ? 'Сначала создайте хотя бы одного агента на вкладке «Агенты». ' : ''}
            {openProjects.length === 0 ? 'Для выпуска токена нужен хотя бы один открытый проект, где вы владелец или участник.' : ''}
          </p>
        ) : null}
        <label>
          Название
          <input
            autoFocus
            placeholder="Например, чтение и взятие задач"
            aria-invalid={Boolean(errors.title)}
            {...register('title')}
          />
          {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
        </label>
        <label>
          Агент
          <select aria-invalid={Boolean(errors.agentId)} disabled={agents.length === 0} {...register('agentId')}>
            <option value="">Выберите агента</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
          {errors.agentId ? <span className="field-error">{errors.agentId.message}</span> : null}
        </label>
        <fieldset className="token-projects">
          <legend>Проекты токена</legend>
          {openProjects.length === 0 ? (
            <p className="note">
              {projects.length === 0 ? (
                <>
                  Проектов нет. <Link to="/projects">Создать проект</Link>
                </>
              ) : (
                'Все ваши проекты закрыты. Откройте проект в настройках, чтобы выпустить для него токен.'
              )}
            </p>
          ) : (
            <div className="check-grid">
              {openProjects.map((project) => (
                <label className="check" key={project.id}>
                  <input type="checkbox" value={project.id} {...register('projectIds')} />
                  <span>{project.name}</span>
                </label>
              ))}
            </div>
          )}
          {errors.projectIds ? <span className="field-error">{errors.projectIds.message}</span> : null}
        </fieldset>
        <fieldset className="token-permission">
          <legend>Дополнительное разрешение</legend>
          <label className="check">
            <input type="checkbox" {...register('hasExtraPermission')} />
            <span>Создавать и править эпики, истории, задачи и зависимости, назначать исполнителя</span>
          </label>
          <p className="note">Без этого разрешения агент может только читать проекты, брать задачи, менять статус и оставлять комментарии.</p>
        </fieldset>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button className="ts-button-save" type="submit" disabled={isLoading || agents.length === 0 || openProjects.length === 0}>
            {isLoading ? 'Выпускаем…' : 'Выпустить токен'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function AgentsPage() {
  usePageTitle('Агенты и токены');
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabPanelId = useId();

  const agentsQuery = useListAgentsQuery();
  const tokensQuery = useListAgentTokensQuery();
  const projectsQuery = useListProjectsQuery();

  const [deleteAgent, { isLoading: isDeletingAgent }] = useDeleteAgentMutation();
  const [revokeToken, { isLoading: isRevoking }] = useRevokeAgentTokenMutation();

  const [deleteTarget, setDeleteTarget] = useState<AgentDto | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AgentTokenDto | null>(null);
  const [renameTarget, setRenameTarget] = useState<AgentDto | null>(null);
  const [createAgentOpen, setCreateAgentOpen] = useState(false);
  const [issueTokenOpen, setIssueTokenOpen] = useState(false);

  const agents = agentsQuery.data ?? [];
  const tokens = tokensQuery.data ?? [];
  const projects = projectsQuery.data ?? [];
  const activeTab: AgentsTab = searchParams.get('tab') === 'tokens' ? 'tokens' : 'agents';

  const selectTab = (tab: AgentsTab) => {
    setSearchParams(tab === 'tokens' ? { tab: 'tokens' } : {}, { replace: true });
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextTab: AgentsTab =
      event.key === 'ArrowLeft' || event.key === 'Home'
        ? 'agents'
        : 'tokens';
    selectTab(nextTab);
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const index = nextTab === 'agents' ? 0 : 1;
    buttons?.[index]?.focus();
  };

  const confirmDeleteAgent = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAgent({ agentId: deleteTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Агент «${deleteTarget.name}» удалён`, 'success');
      setDeleteTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    try {
      await revokeToken({ tokenId: revokeTarget.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Токен «${revokeTarget.title}» отозван`, 'success');
      setRevokeTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  if (agentsQuery.isLoading || tokensQuery.isLoading || projectsQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Агенты и токены</h1>
        <div className="work">
          <div className="state-box" role="status">
            Загрузка справочника агентов и токенов…
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Агенты и токены</h1>
      <div className="scope">
        <span>{countLabel(agents.length, 'агент', 'агента', 'агентов')}</span>
        <span>{countLabel(tokens.length, 'токен', 'токена', 'токенов')}</span>
      </div>
      <nav className="tools" aria-label="Разделы" role="tablist">
        <button
          type="button"
          role="tab"
          id={`${tabPanelId}-agents-tab`}
          aria-selected={activeTab === 'agents'}
          aria-controls={`${tabPanelId}-agents`}
          tabIndex={activeTab === 'agents' ? 0 : -1}
          onClick={() => selectTab('agents')}
          onKeyDown={onTabKeyDown}
        >
          Агенты
        </button>
        <button
          type="button"
          role="tab"
          id={`${tabPanelId}-tokens-tab`}
          aria-selected={activeTab === 'tokens'}
          aria-controls={`${tabPanelId}-tokens`}
          tabIndex={activeTab === 'tokens' ? 0 : -1}
          onClick={() => selectTab('tokens')}
          onKeyDown={onTabKeyDown}
        >
          Токены
        </button>
      </nav>
      <div className="work">
        {activeTab === 'agents' ? (
          <section
            className="panel"
            id={`${tabPanelId}-agents`}
            role="tabpanel"
            aria-labelledby={`${tabPanelId}-agents-tab`}
          >
            <div className="toolbar toolbar-between">
              <h2>Справочник агентов</h2>
              <button type="button" className="ts-button-save" onClick={() => setCreateAgentOpen(true)}>
                Создать агента
              </button>
            </div>
            {agentsQuery.isError ? (
              <p className="alert error" role="alert">
                {getErrorMessage(agentsQuery.error)}
              </p>
            ) : agents.length === 0 ? (
              <div className="state-box">
                <h2>Агентов пока нет</h2>
                <p>Нажмите «Создать агента», затем выпустите для него токен на вкладке «Токены».</p>
              </div>
            ) : (
              <ul className="list">
                {agents.map((agent) => (
                  <li key={agent.id}>
                    <div className="row">
                      <span>
                        <strong>{agent.name}</strong>
                        <span className="meta">
                          {agent.taskCount === 0
                            ? 'Нет назначенных задач'
                            : `Назначен на ${countLabel(agent.taskCount, 'задачу', 'задачи', 'задач')}`}{' '}
                          · действующих токенов: {agent.activeTokenCount}
                          {agent.canDelete
                            ? ' · можно удалить'
                            : agent.taskCount > 0
                              ? ' · удалить нельзя, пока есть задачи'
                              : ' · удалить нельзя, пока есть действующие токены'}
                        </span>
                      </span>
                      <div className="actions">
                        <button type="button" className="quiet" onClick={() => setRenameTarget(agent)}>
                          Переименовать
                        </button>
                        <button
                          type="button"
                          className="quiet danger"
                          disabled={!agent.canDelete}
                          title={
                            agent.canDelete
                              ? undefined
                              : agent.taskCount > 0
                                ? 'Сначала смените исполнителя у задач этого агента'
                                : 'Сначала отзовите все действующие токены агента'
                          }
                          onClick={() => setDeleteTarget(agent)}
                        >
                          Удалить
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section
            className="panel"
            id={`${tabPanelId}-tokens`}
            role="tabpanel"
            aria-labelledby={`${tabPanelId}-tokens-tab`}
          >
            <div className="toolbar toolbar-between">
              <h2>Токены</h2>
              <button type="button" className="ts-button-save" onClick={() => setIssueTokenOpen(true)}>
                Выпустить токен
              </button>
            </div>
            <p className="note">
              Значение токена показывается один раз, сразу после выпуска. В списке остаются название, проекты и признак
              отзыва. Токен действует до отзыва; отдельного срока действия нет.
            </p>
            {tokensQuery.isError ? (
              <p className="alert error" role="alert">
                {getErrorMessage(tokensQuery.error)}
              </p>
            ) : tokens.length === 0 ? (
              <div className="state-box">
                <h2>Токенов пока нет</h2>
                <p>Нажмите «Выпустить токен»: укажите название, агента, проекты и признак дополнительного разрешения.</p>
              </div>
            ) : (
              <ul className="list">
                {tokens.map((token) => (
                  <li key={token.id}>
                    <div className="row">
                      <span>
                        <strong>{token.title}</strong>
                        <span className="meta">
                          {token.agentName} ·{' '}
                          {token.projects.length > 0
                            ? token.projects.map((project) => `${project.name}${project.isClosed ? ' (закрыт)' : ''}`).join(', ')
                            : 'проекты не указаны'}{' '}
                          ·{' '}
                          {token.hasExtraPermission
                            ? 'дополнительное разрешение'
                            : 'без дополнительного разрешения'}{' '}
                          · {token.isRevoked ? 'отозван' : 'действует'} · выпущен {formatDate(token.createdAt)}
                        </span>
                      </span>
                      {token.isRevoked ? (
                        <span className="state-off small">Отозван</span>
                      ) : (
                        <button type="button" className="quiet danger" onClick={() => setRevokeTarget(token)}>
                          Отозвать
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {createAgentOpen ? <CreateAgentModal onClose={() => setCreateAgentOpen(false)} /> : null}
      {issueTokenOpen ? (
        <IssueTokenModal agents={agents} projects={projects} onClose={() => setIssueTokenOpen(false)} />
      ) : null}
      {renameTarget ? <AgentRenameModal agent={renameTarget} onClose={() => setRenameTarget(null)} /> : null}
      {deleteTarget ? (
        <ConfirmDialog
          title="Удалить агента?"
          confirmLabel="Удалить агента"
          busy={isDeletingAgent}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDeleteAgent()}
        >
          <p>
            Агент «{deleteTarget.name}» будет удалён. Его отозванные токены больше не будут отображаться в списке. Если агент
            оставлял комментарии, они останутся в задачах без имени автора.
          </p>
        </ConfirmDialog>
      ) : null}
      {revokeTarget ? (
        <ConfirmDialog
          title="Отозвать токен?"
          confirmLabel="Отозвать токен"
          busy={isRevoking}
          onClose={() => setRevokeTarget(null)}
          onConfirm={() => void confirmRevoke()}
        >
          <p>
            Токен «{revokeTarget.title}» перестанет работать сразу: агент потеряет доступ к проектам этого токена. Если агент
            назначен на задачи, он останется исполнителем, пока его не сменят. Восстановить токен нельзя - можно только
            выпустить новый.
          </p>
        </ConfirmDialog>
      ) : null}
    </main>
  );
}
