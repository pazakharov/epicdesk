import { HttpException } from '@nestjs/common';

export interface FieldError {
  field: string;
  message: string;
}

export class AppException extends HttpException {
  constructor(
    status: number,
    public readonly code: string,
    public readonly detail: string,
    public readonly errors?: FieldError[],
  ) {
    super({ code, detail, errors }, status);
  }
}

export const badRequest = (code: string, detail: string, errors?: FieldError[]) =>
  new AppException(400, code, detail, errors);
export const unauthorized = (code: string, detail: string, errors?: FieldError[]) =>
  new AppException(401, code, detail, errors);
export const forbidden = (code: string, detail: string, errors?: FieldError[]) =>
  new AppException(403, code, detail, errors);
export const notFound = (code: string, detail: string) => new AppException(404, code, detail);
export const conflict = (code: string, detail: string, errors?: FieldError[]) =>
  new AppException(409, code, detail, errors);
