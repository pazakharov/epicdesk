export interface FieldError {
  field: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  errors?: FieldError[];
}

export interface ApiError {
  status: number | 'FETCH_ERROR' | 'PARSING_ERROR';
  code: string;
  message: string;
  problem?: ProblemDetails;
  errors?: FieldError[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function toApiError(status: number, payload: unknown): ApiError {
  if (isRecord(payload) && typeof payload.code === 'string' && typeof payload.detail === 'string') {
    const problem: ProblemDetails = {
      type: typeof payload.type === 'string' ? payload.type : 'about:blank',
      title: typeof payload.title === 'string' ? payload.title : `Ошибка ${status}`,
      status: typeof payload.status === 'number' ? payload.status : status,
      detail: payload.detail,
      instance: typeof payload.instance === 'string' ? payload.instance : '',
      code: payload.code,
      errors: Array.isArray(payload.errors)
        ? payload.errors
            .filter(isRecord)
            .map((item) => ({ field: String(item.field ?? ''), message: String(item.message ?? '') }))
        : undefined,
    };
    return {
      status,
      code: problem.code,
      message: problem.detail,
      problem,
      errors: problem.errors,
    };
  }

  let message = `Сервер вернул ошибку ${status}`;
  if (isRecord(payload)) {
    if (typeof payload.detail === 'string') message = payload.detail;
    else if (typeof payload.message === 'string') message = payload.message;
    else if (Array.isArray(payload.message)) message = payload.message.map(String).join('; ');
  }
  return { status, code: `HTTP_${status}`, message };
}

export function getErrorMessage(error: unknown): string {
  if (isRecord(error) && typeof error.message === 'string') return error.message;
  if (typeof error === 'string') return error;
  return 'Не удалось выполнить действие. Попробуйте ещё раз.';
}

export function getErrorCode(error: unknown): string | null {
  if (isRecord(error) && typeof error.code === 'string') return error.code;
  return null;
}

/** Преобразует ошибки полей Problem Details в ошибки полей react-hook-form. */
export function getFieldErrors(error: unknown): FieldError[] {
  if (!isRecord(error)) return [];
  const direct = Array.isArray(error.errors) ? error.errors : [];
  if (direct.length > 0) {
    return direct
      .filter(isRecord)
      .map((item) => ({ field: String(item.field ?? ''), message: String(item.message ?? '') }));
  }
  const problem = isRecord(error.problem) ? error.problem : null;
  const nested = problem && Array.isArray(problem.errors) ? problem.errors : [];
  return nested
    .filter(isRecord)
    .map((item) => ({ field: String(item.field ?? ''), message: String(item.message ?? '') }));
}
