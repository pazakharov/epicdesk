import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { refreshSession } from '../api/session';
import { authActions } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

/** Пытается восстановить сессию из HttpOnly refresh-cookie один раз при запуске SPA. */
export function AuthBootstrap({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    let cancelled = false;
    void refreshSession().then((outcome) => {
      if (cancelled) return;
      if (outcome.ok && outcome.accessToken && outcome.user) {
        dispatch(authActions.credentialsSet({ accessToken: outcome.accessToken, user: outcome.user }));
      } else {
        dispatch(authActions.markGuest());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  return <>{children}</>;
}

function FullPageLoader() {
  return (
    <main className="gate">
      <p className="gate-loader" role="status">
        Проверка сессии…
      </p>
    </main>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAppSelector((state) => state.auth.status);
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'guest') return <Navigate to="/login" replace state={{ from: location }} />;
  return <>{children}</>;
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const status = useAppSelector((state) => state.auth.status);
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'authenticated') return <Navigate to="/projects" replace />;
  return <>{children}</>;
}
