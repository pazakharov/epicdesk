import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useRequestPasswordResetMutation } from '../../api/generated/api';
import { getErrorMessage } from '../../api/problems';
import { usePageTitle } from '../../lib/usePageTitle';

const schema = z.object({
  email: z.string().trim().min(1, 'Введите почту').email('Укажите корректный адрес почты'),
});

type FormValues = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  usePageTitle('Сброс пароля');
  const [requestReset, { isLoading }] = useRequestPasswordResetMutation();
  const [result, setResult] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await requestReset({ emailRequestDto: values }).unwrap();
      setResult(response.message);
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  });

  return (
    <main className="gate">
      <div className="sheet">
        <Link className="brand" to="/login">
          Задачи
        </Link>
        <h1 className="ts-title">Сброс пароля</h1>
        <p className="note">
          Укажите почту учётной записи. Если адрес зарегистрирован, мы отправим ссылку для установки нового пароля.
          Ссылка действует 1 час.
        </p>
        {result ? (
          <p className="alert success" role="status">
            {result}
          </p>
        ) : null}
        <form className="form" onSubmit={onSubmit} noValidate>
          {serverError ? (
            <p className="alert error" role="alert">
              {serverError}
            </p>
          ) : null}
          <label>
            Почта
            <input type="email" autoComplete="username" autoFocus {...register('email')} />
            {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
          </label>
          <button className="ts-button-save" type="submit" disabled={isLoading}>
            {isLoading ? 'Отправляем…' : 'Отправить ссылку'}
          </button>
        </form>
        <p className="note">
          На первом этапе письмо записывается в лог сервера с меткой <code>[MAIL:log]</code>.
        </p>
        <p>
          <Link to="/login">Вернуться ко входу</Link>
        </p>
      </div>
    </main>
  );
}
