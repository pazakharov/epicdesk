import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { useLoginMutation, useResendVerificationMutation } from '../../api/generated/api';
import { getErrorCode, getErrorMessage } from '../../api/problems';
import { usePageTitle } from '../../lib/usePageTitle';
import { applyServerFieldErrors } from '../../lib/forms';
import { useToast } from '../../lib/toast';
import { authActions } from '../../store/authSlice';
import { useAppDispatch } from '../../store/hooks';

const schema = z.object({
  email: z.string().trim().min(1, 'Введите почту').email('Укажите корректный адрес почты'),
  password: z.string().min(1, 'Введите пароль'),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  usePageTitle('Вход');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [login, { isLoading }] = useLoginMutation();
  const [resend, { isLoading: isResending }] = useResendVerificationMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setUnverified(false);
    try {
      const result = await login({ loginDto: values }).unwrap();
      dispatch(authActions.credentialsSet({ accessToken: result.accessToken, user: result.user }));
      const state = location.state as { from?: { pathname?: string } } | null;
      const target = state?.from?.pathname && !state.from.pathname.startsWith('/login') ? state.from.pathname : '/projects';
      navigate(target, { replace: true });
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['email', 'password'])) {
        setServerError(getErrorMessage(error));
        if (getErrorCode(error) === 'EMAIL_NOT_VERIFIED') setUnverified(true);
      }
    }
  });

  const handleResend = async () => {
    const email = getValues('email').trim();
    if (!email) {
      setError('email', { type: 'manual', message: 'Сначала укажите почту' });
      return;
    }
    try {
      const result = await resend({ emailRequestDto: { email } }).unwrap();
      toast.notify(result.message, 'success');
    } catch (error) {
      toast.notify(getErrorMessage(error), 'error');
    }
  };

  return (
    <main className="gate">
      <div className="sheet">
        <h1 className="ts-title login-title">Вход</h1>
        <form className="form" onSubmit={onSubmit} noValidate>
          {serverError ? (
            <p className="alert error" role="alert">
              {serverError}
            </p>
          ) : null}
          {unverified ? (
            <div className="stack-sm">
              <p className="note">Подтвердите почту по ссылке из письма. Письмо можно запросить повторно.</p>
              <button type="button" className="quiet" onClick={() => void handleResend()} disabled={isResending}>
                {isResending ? 'Отправляем…' : 'Отправить письмо ещё раз'}
              </button>
            </div>
          ) : null}
          <label>
            Почта
            <input
              type="email"
              autoComplete="username"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
          </label>
          <label>
            Пароль
            <input
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
          </label>
          <button className="ts-button-save" type="submit" disabled={isLoading}>
            {isLoading ? 'Входим…' : 'Войти'}
          </button>
        </form>
        <p>
          <Link to="/forgot-password">Забыли пароль?</Link>
        </p>
        <p>
          Нет учётной записи? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </div>
    </main>
  );
}
