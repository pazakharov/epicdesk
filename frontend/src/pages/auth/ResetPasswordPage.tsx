import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useConfirmPasswordResetMutation } from '../../api/generated/api';
import { getErrorMessage } from '../../api/problems';
import { applyServerFieldErrors } from '../../lib/forms';
import { usePageTitle } from '../../lib/usePageTitle';

const schema = z
  .object({
    password: z.string().min(8, 'Пароль должен содержать не менее 8 символов'),
    passwordConfirm: z.string().min(1, 'Повторите пароль'),
  })
  .refine((values) => values.password === values.passwordConfirm, {
    path: ['passwordConfirm'],
    message: 'Пароли не совпадают',
  });

type FormValues = z.infer<typeof schema>;

export function ResetPasswordPage() {
  usePageTitle('Новый пароль');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [confirmReset, { isLoading }] = useConfirmPasswordResetMutation();
  const [success, setSuccess] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', passwordConfirm: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const result = await confirmReset({
        passwordResetConfirmDto: { token, password: values.password, passwordConfirm: values.passwordConfirm },
      }).unwrap();
      setSuccess(result.message);
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, ['password', 'passwordConfirm'])) {
        setServerError(getErrorMessage(error));
      }
    }
  });

  return (
    <main className="gate">
      <div className="sheet">
        <Link className="brand" to="/login">
          Задачи
        </Link>
        <h1 className="ts-title">Новый пароль</h1>
        {!token ? (
          <>
            <p className="alert error" role="alert">
              В ссылке отсутствует токен сброса пароля. Запросите новое письмо.
            </p>
            <p>
              <Link className="ts-button-save" to="/forgot-password">
                Запросить ссылку
              </Link>
            </p>
          </>
        ) : success ? (
          <>
            <p className="alert success" role="status">
              {success}
            </p>
            <p className="note">Токены агентов продолжают действовать до явного отзыва.</p>
            <p>
              <Link className="ts-button-save" to="/login">
                Войти с новым паролем
              </Link>
            </p>
          </>
        ) : (
          <>
            <p className="note">Придумайте новый пароль не короче 8 символов и введите его дважды.</p>
            <form className="form" onSubmit={onSubmit} noValidate>
              {serverError ? (
                <p className="alert error" role="alert">
                  {serverError}
                </p>
              ) : null}
              <label>
                Новый пароль
                <input type="password" autoComplete="new-password" autoFocus {...register('password')} />
                {errors.password ? <span className="field-error">{errors.password.message}</span> : null}
              </label>
              <label>
                Пароль ещё раз
                <input type="password" autoComplete="new-password" {...register('passwordConfirm')} />
                {errors.passwordConfirm ? <span className="field-error">{errors.passwordConfirm.message}</span> : null}
              </label>
              <button className="ts-button-save" type="submit" disabled={isLoading}>
                {isLoading ? 'Сохраняем…' : 'Сохранить пароль'}
              </button>
            </form>
            <p>
              <Link to="/forgot-password">Запросить новую ссылку</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
