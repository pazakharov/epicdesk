import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useRegisterMutation } from '../../api/generated/api';
import { getErrorMessage } from '../../api/problems';
import { applyServerFieldErrors } from '../../lib/forms';
import { usePageTitle } from '../../lib/usePageTitle';

const schema = z
  .object({
    email: z.string().trim().min(1, 'Введите почту').email('Укажите корректный адрес почты'),
    password: z.string().min(8, 'Пароль должен содержать не менее 8 символов'),
    passwordConfirm: z.string().min(1, 'Повторите пароль'),
  })
  .refine((values) => values.password === values.passwordConfirm, {
    path: ['passwordConfirm'],
    message: 'Пароли не совпадают',
  });

type FormValues = z.infer<typeof schema>;

export function RegisterPage() {
  usePageTitle('Регистрация');
  const [registerUser, { isLoading }] = useRegisterMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<{ message: string; email: string } | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', passwordConfirm: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await registerUser({ registerDto: values }).unwrap();
      setRegistered(result);
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['email', 'password', 'passwordConfirm'])) {
        const code = (error as { code?: string })?.code;
        if (code === 'EMAIL_TAKEN') setError('email', { type: 'server', message: getErrorMessage(error) });
        else setServerError(getErrorMessage(error));
      }
    }
  });

  if (registered) {
    return (
      <main className="gate">
        <div className="sheet">
          <h1 className="ts-title">Проверьте почту</h1>
          <p className="alert success" role="status">
            {registered.message}
          </p>
          <p className="note">
            Письмо со ссылкой подтверждения отправлено на <strong>{registered.email}</strong>. Ссылка действует 24 часа.
            На первом этапе письмо записывается в лог сервера с меткой <code>[MAIL:log]</code>.
          </p>
          <p>
            <Link className="ts-button-save" to="/login">
              Перейти ко входу
            </Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="gate">
      <div className="sheet">
        <h1 className="ts-title">Регистрация</h1>
        <p className="note">
          Почта станет логином. Пароль - не меньше 8 символов, вводится дважды. После регистрации нужно подтвердить почту.
        </p>
        <form className="form" onSubmit={onSubmit} noValidate>
          {serverError ? (
            <p className="alert error" role="alert">
              {serverError}
            </p>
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
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
          </label>
          <label>
            Пароль ещё раз
            <input
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.passwordConfirm)}
              {...register('passwordConfirm')}
            />
            {errors.passwordConfirm ? <span className="field-error">{errors.passwordConfirm.message}</span> : null}
          </label>
          <button className="ts-button-save" type="submit" disabled={isLoading}>
            {isLoading ? 'Создаём…' : 'Создать учётную запись'}
          </button>
        </form>
        <p>
          Уже есть учётная запись? <Link to="/login">Войти</Link>
        </p>
      </div>
    </main>
  );
}
