import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { invalidateAllData } from '../api/cache';
import {
  useGetProjectQuery,
  useInviteMemberMutation,
  useLeaveProjectMutation,
  useListProjectMembersQuery,
  useRemoveMemberMutation,
  useTransferOwnershipMutation,
  type MemberDto,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ProjectNav } from '../components/ProjectNav';
import { applyServerFieldErrors } from '../lib/forms';
import { countLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const inviteSchema = z.object({
  email: z.string().trim().min(1, 'Введите почту пользователя').email('Укажите корректный адрес почты'),
});
type InviteValues = z.infer<typeof inviteSchema>;

function InviteMemberModal({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const [inviteMember, { isLoading }] = useInviteMemberMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<InviteValues>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await inviteMember({ projectId, inviteMemberDto: values }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Приглашение отправлено на ${values.email}`, 'success');
      onClose();
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['email'])) setServerError(getErrorMessage(error));
    }
  });

  return (
    <Modal title="Пригласить участника" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="note">
          Укажите почту зарегистрированного пользователя. Приглашение появится у него в разделе «Приглашения»; после
          принятия он станет участником.
        </p>
        {serverError ? (
          <p className="alert error" role="alert">
            {serverError}
          </p>
        ) : null}
        <label>
          Почта (логин)
          <input type="email" autoFocus autoComplete="off" aria-invalid={Boolean(errors.email)} {...register('email')} />
          {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
        </label>
        <div className="modal-actions">
          <button type="button" className="quiet" onClick={onClose} disabled={isLoading}>
            Отмена
          </button>
          <button type="submit" className="ts-button-save" disabled={isLoading}>
            {isLoading ? 'Отправляем…' : 'Отправить приглашение'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function MembersPage() {
  const { projectId = '' } = useParams();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const currentUser = useAppSelector((state) => state.auth.user);

  const projectQuery = useGetProjectQuery({ projectId }, { skip: !projectId });
  const membersQuery = useListProjectMembersQuery({ projectId }, { skip: !projectId });

  const [removeMember, { isLoading: isRemoving }] = useRemoveMemberMutation();
  const [transferOwnership, { isLoading: isTransferring }] = useTransferOwnershipMutation();
  const [leaveProject, { isLoading: isLeaving }] = useLeaveProjectMutation();

  const [transferTarget, setTransferTarget] = useState<MemberDto | null>(null);
  const [removeTarget, setRemoveTarget] = useState<MemberDto | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  const project = projectQuery.data;
  usePageTitle(project ? `Участники - ${project.name}` : 'Участники');

  if (projectQuery.isLoading || membersQuery.isLoading) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Участники</h1>
        <div className="work">
          <div className="state-box" role="status">
            Загрузка участников…
          </div>
        </div>
      </main>
    );
  }

  if (projectQuery.isError || !project) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Участники</h1>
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

  if (membersQuery.isError || !membersQuery.data) {
    return (
      <main id="work" className="ts-switchboard">
        <h1 className="title ts-title">Участники</h1>
        <div className="work">
          <div className="state-box" role="alert">
            <h2>Не удалось загрузить участников</h2>
            <p>{getErrorMessage(membersQuery.error)}</p>
            <div className="actions">
              <button type="button" className="quiet" onClick={() => void membersQuery.refetch()}>
                Повторить
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const { members, invitations } = membersQuery.data;
  const readOnly = project.isClosed;
  const isOwner = project.isOwner;

  const confirmRemove = async () => {
    if (!removeTarget) return;
    try {
      await removeMember({ projectId: project.id, userId: removeTarget.userId }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Участник ${removeTarget.email} исключён из проекта`, 'success');
      setRemoveTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmTransfer = async () => {
    if (!transferTarget) return;
    try {
      await transferOwnership({
        projectId: project.id,
        transferOwnershipDto: { userId: transferTarget.userId },
      }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Владение проектом передано участнику ${transferTarget.email}`, 'success');
      setTransferTarget(null);
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  const confirmLeave = async () => {
    try {
      await leaveProject({ projectId: project.id }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(`Вы вышли из проекта «${project.name}»`, 'success');
      setLeaveOpen(false);
      navigate('/projects');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Участники</h1>
      <div className="scope">
        <span>{project.name}</span>
        <span>
          {isOwner ? 'Вы - владелец' : 'Вы - участник'}
          {readOnly ? ' · только просмотр' : ''}
        </span>
      </div>
      <ProjectNav projectId={project.id} />
      <div className="work">
        {readOnly ? (
          <p className="banner">
            Проект закрыт и доступен только для просмотра. Приглашать, исключать участников и передавать владение нельзя.
            {isOwner ? ' Открыть проект или удалить его может владелец.' : ' Изменения станут доступны после повторного открытия владельцем.'}
          </p>
        ) : null}
        <p className="note">
          Приглашать и исключать участников, передавать владение, закрывать и удалять проект может только владелец. После
          исключения или выхода токены агентов пользователя перестают открывать этот проект.
        </p>

        <div className="toolbar toolbar-between">
          <h2 className="ts-title" style={{ margin: 0, fontSize: '1.05rem' }}>
            Участники проекта
          </h2>
          {isOwner && !readOnly ? (
            <button type="button" className="ts-button-save" onClick={() => setInviteOpen(true)}>
              Пригласить
            </button>
          ) : null}
        </div>

        <ul className="list">
          {members.map((member) => {
            const memberIsOwner = member.userId === project.ownerUserId;
            const isSelf = member.userId === currentUser?.id;
            return (
              <li key={member.userId}>
                <div className="row">
                  <span>
                    <strong>
                      {member.email}
                      {isSelf ? ' (вы)' : ''}
                    </strong>
                    <span className="meta">
                      {memberIsOwner ? 'Владелец' : 'Участник'} · {member.email}
                    </span>
                  </span>
                  {isOwner && !readOnly && !memberIsOwner ? (
                    <div className="actions">
                      <button type="button" className="quiet" onClick={() => setTransferTarget(member)}>
                        Передать владение
                      </button>
                      <button type="button" className="quiet danger" onClick={() => setRemoveTarget(member)}>
                        Исключить
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
          {invitations.map((invitation) => (
            <li key={invitation.id}>
              <div className="row">
                <span>
                  <strong>{invitation.invitedUserEmail}</strong>
                  <span className="meta">Приглашение отправлено · ждёт ответа</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
        {invitations.length > 0 ? (
          <p className="note">Ожидающих приглашений: {countLabel(invitations.length, 'приглашение', 'приглашения', 'приглашений')}.</p>
        ) : null}

        {!isOwner && !readOnly ? (
          <section className="panel">
            <h2>Участие в проекте</h2>
            <p className="note">
              Выйти из проекта можно в любой момент. После выхода проект пропадёт из вашего списка, а токены ваших агентов
              перестанут открывать его. Владелец может выйти только после передачи владения.
            </p>
            <div className="actions">
              <button type="button" className="quiet danger" onClick={() => setLeaveOpen(true)}>
                Выйти из проекта
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {transferTarget ? (
        <ConfirmDialog
          title="Передать владение?"
          confirmLabel="Передать владение"
          tone="primary"
          busy={isTransferring}
          onClose={() => setTransferTarget(null)}
          onConfirm={() => void confirmTransfer()}
        >
          <p>
            Новым владельцем проекта станет <strong>{transferTarget.email}</strong>. Вы останетесь участником проекта, но
            приглашать и исключать участников, закрывать и удалять проект, передавать владение сможет новый владелец.
          </p>
        </ConfirmDialog>
      ) : null}
      {removeTarget ? (
        <ConfirmDialog
          title="Исключить участника?"
          confirmLabel="Исключить"
          busy={isRemoving}
          onClose={() => setRemoveTarget(null)}
          onConfirm={() => void confirmRemove()}
        >
          <p>
            Участник <strong>{removeTarget.email}</strong> потеряет доступ к проекту. Проект пропадёт из его списка, а токены
            его агентов перестанут открывать проект.
          </p>
        </ConfirmDialog>
      ) : null}
      {leaveOpen ? (
        <ConfirmDialog
          title="Выйти из проекта?"
          confirmLabel="Выйти из проекта"
          busy={isLeaving}
          onClose={() => setLeaveOpen(false)}
          onConfirm={() => void confirmLeave()}
        >
          <p>
            Проект «{project.name}» пропадёт из вашего списка. Токены ваших агентов перестанут открывать его. Вернуться можно
            будет только по новому приглашению владельца.
          </p>
        </ConfirmDialog>
      ) : null}
      {inviteOpen && isOwner && !readOnly ? (
        <InviteMemberModal projectId={project.id} onClose={() => setInviteOpen(false)} />
      ) : null}
    </main>
  );
}
