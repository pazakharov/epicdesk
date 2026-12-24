import { useEffect } from 'react';
import { Link } from 'react-router';
import { getMcpUrl } from '../lib/publicUrls';
import { useToast } from '../lib/toast';
import { usePageTitle } from '../lib/usePageTitle';
import { issuedTokenActions } from '../store/issuedTokenSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

export function TokenIssuedPage() {
  usePageTitle('Токен выпущен');
  const dispatch = useAppDispatch();
  const toast = useToast();
  const issued = useAppSelector((state) => state.issuedToken.value);
  const mcpUrl = getMcpUrl();

  useEffect(
    () => () => {
      dispatch(issuedTokenActions.issuedTokenCleared());
    },
    [dispatch],
  );

  const copy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.token);
      toast.notify('Значение токена скопировано', 'success');
    } catch {
      toast.notify('Не удалось скопировать автоматически. Выделите значение токена и скопируйте вручную.', 'error');
    }
  };

  return (
    <main id="work" className="ts-switchboard">
      <h1 className="title ts-title">Токен выпущен</h1>
      <div className="scope">
        <span>{issued ? issued.agentName : 'Значение не хранится'}</span>
        {issued ? <span>{issued.projects.map((project) => project.name).join(', ')}</span> : null}
      </div>
      <nav className="tools" aria-label="Разделы">
        <Link to="/agents">Агенты и токены</Link>
        <Link to="/agents/tokens/issued" aria-current="page">
          Значение токена
        </Link>
      </nav>
      <div className="work">
        {issued ? (
          <>
            <p className="banner">Скопируйте значение сейчас. Позже система его не покажет: в списке токенов останутся только название, проекты и признак отзыва.</p>
            <section className="panel">
              <dl className="facts">
                <div>
                  <dt>Название</dt>
                  <dd>{issued.title}</dd>
                </div>
                <div>
                  <dt>Агент</dt>
                  <dd>{issued.agentName}</dd>
                </div>
                <div>
                  <dt>Проекты</dt>
                  <dd>{issued.projects.map((project) => project.name).join(', ')}</dd>
                </div>
                <div>
                  <dt>Дополнительное разрешение</dt>
                  <dd>{issued.hasExtraPermission ? 'Да' : 'Нет'}</dd>
                </div>
                <div>
                  <dt>Значение токена</dt>
                  <dd className="token-value">{issued.token}</dd>
                </div>
              </dl>
              <div className="copy-row">
                <button type="button" className="ts-button-save" onClick={() => void copy()}>
                  Скопировать токен
                </button>
                <Link className="quiet" to="/agents?tab=tokens">
                  К списку токенов
                </Link>
              </div>
              <p className="note">
                Передайте токен агенту. Подключение к MCP: URL <code>{mcpUrl}</code>, заголовок{' '}
                <code>Authorization: Bearer agt_...</code>. Тот же токен работает с REST API <code>/api/v1</code> с теми же
                правами.
              </p>
            </section>
          </>
        ) : (
          <div className="state-box">
            <h2>Значение токена больше не отображается</h2>
            <p>
              Токен показывается один раз сразу после выпуска. Если вы не успели его скопировать, отзовите токен в списке и
              выпустите новый.
            </p>
            <div className="actions">
              <Link className="ts-button-save" to="/agents?tab=tokens">
                К списку токенов
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
