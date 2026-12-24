import { useState } from 'react';
import { invalidateAllData } from '../api/cache';
import {
  useAcceptInvitationMutation,
  useDeclineInvitationMutation,
  useListIncomingInvitationsQuery,
} from '../api/generated/api';
import { getErrorMessage } from '../api/problems';
import { countLabel } from '../lib/format';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { useAppDispatch } from '../store/hooks';

export function InvitationsPage() {
  usePageTitle('Приглашения');
  const dispatch = useAppDispatch();
  const toast = useToast();
  const invitationsQuery = useListIncomingInvitationsQuery();
  const [acceptInvitation] = useAcceptInvitationMutation();
  const [declineInvitation] = useDeclineInvitationMutation();
  const [busyInvitation, setBusyInvitation] = useState<string | null>(null);

  const invitations = invitationsQuery.data ?? [];

  const respond = async (invitationId: string, decision: 'accept' | 'decline') => {
    setBusyInvitation(`${invitationId}:${decision}`);
    try {
      const result =
        decision === 'accept'
          ? await acceptInvitation({ invitationId }).unwrap()
          : await declineInvitation({ invitationId }).unwrap();
      await invalidateAllData(dispatch);
      toast.notify(result.message, 'success');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    } finally {
      setBusyInvitation(null);
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Приглашения</h1>
      <div className="scope">
        <span>{countLabel(invitations.length, 'приглашение', 'приглашения', 'приглашений')}</span>
      </div>
      <div className="work">
        <section className="panel" id="invite" aria-labelledby="invite-title">
          <h2 id="invite-title">Входящие приглашения</h2>
          {invitationsQuery.isLoading ? (
            <p className="note" role="status">
              Загрузка приглашений…
            </p>
          ) : invitationsQuery.isError ? (
            <div className="stack-sm">
              <p className="alert error" role="alert">
                {getErrorMessage(invitationsQuery.error)}
              </p>
              <div className="actions">
                <button type="button" className="quiet" onClick={() => void invitationsQuery.refetch()}>
                  Повторить
                </button>
              </div>
            </div>
          ) : invitations.length === 0 ? (
            <p className="note">Новых приглашений нет.</p>
          ) : (
            <div className="stack">
              {invitations.map((invitation, index) => (
                <div key={invitation.id} className="stack-sm">
                  {index > 0 ? <hr className="story-divider" /> : null}
                  <p>
                    <strong>{invitation.invitedByEmail}</strong> приглашает вас в проект «{invitation.projectName}».
                  </p>
                  <div className="actions">
                    <button
                      type="button"
                      className="ts-button-save"
                      disabled={busyInvitation !== null}
                      onClick={() => void respond(invitation.id, 'accept')}
                    >
                      {busyInvitation === `${invitation.id}:accept` ? 'Принимаем…' : 'Принять приглашение'}
                    </button>
                    <button
                      type="button"
                      className="quiet"
                      disabled={busyInvitation !== null}
                      onClick={() => void respond(invitation.id, 'decline')}
                    >
                      {busyInvitation === `${invitation.id}:decline` ? 'Отклоняем…' : 'Отклонить'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
