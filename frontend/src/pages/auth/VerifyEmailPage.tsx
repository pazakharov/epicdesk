import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useResendVerificationMutation, useVerifyEmailMutation } from '../../api/generated/api';
import { getErrorMessage } from '../../api/problems';
import { usePageTitle } from '../../lib/usePageTitle';

const resendSchema = z.object({
  email: z.string().trim().min(1, 'Введите почту').email('Укажите корректный адрес почты'),
});

type ResendValues = z.infer<typeof resendSchema>;

export function VerifyEmailPage() {
  usePageTitle('Подтверждение почты');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [verifyEmail] = useVerifyEmailMutation();
  const [resend, { isLoading: isResending }] = useResendVerificationMutation();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? '' : 'В ссылке отсутствует токен подтверждения.');
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const started = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendValues>({ resolver: zodResolver(resendSchema), defaultValues: { email: '' } });

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const result = await verifyEmail({ verifyEmailDto: { token } }).unwrap();
        setStatus('success');
        setMessage(result.message);
      } catch (error) {
        setStatus('error');
        setMessage(getErrorMessage(error));
      }
    })();
  }, [token, verifyEmail]);

  const onResend = handleSubmit(async (values) => {
    setResendMessage(null);
    try {
      const result = await resend({ emailRequestDto: values }).unwrap();
      setResendMessage(result.message);
    } catch (error) {
      setResendMessage(getErrorMessage(error));
    }
  });

  return (
    <main className="gate">
      <div className="sheet">
        <Link className="brand" to="/login">
          Задачи
        </Link>
        <h1 className="ts-title">Подтверждение почты</h1>
        {status === 'loading' ? (
          <p className="gate-loader" role="status">
            Проверяем ссылку…
          </p>
        ) : null}
        {status === 'success' ? (
          <>
            <p className="alert success" role="status">
              {message}
            </p>
            <p>
              <Link className="ts-button-save" to="/login">
                Перейти ко входу
              </Link>
            </p>
          </>
        ) : null}
        {status === 'error' ? (
          <>
            <p className="alert error" role="alert">
              {message}
            </p>
            <p className="note">
              Запросите новое письмо: укажите почту, на которую регистрировались. Ссылка из старого письма станет
              недействительной.
            </p>
            <form className="form" onSubmit={onResend} noValidate>
              {resendMessage ? (
                <p className="alert info" role="status">
                  {resendMessage}
                </p>
              ) : null}
              <label>
                Почта
                <input type="email" autoComplete="username" {...register('email')} />
                {errors.email ? <span className="field-error">{errors.email.message}</span> : null}
              </label>
              <button className="ts-button-save" type="submit" disabled={isResending}>
                {isResending ? 'Отправляем…' : 'Отправить письмо ещё раз'}
              </button>
            </form>
            <p>
              <Link to="/login">Ко входу</Link>
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}
