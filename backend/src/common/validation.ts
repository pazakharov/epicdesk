import type { ValidationError } from 'class-validator';
import { AppException, type FieldError } from './exceptions.js';

function collect(errors: ValidationError[], parent = '', out: FieldError[] = []): FieldError[] {
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      for (const message of Object.values(error.constraints)) {
        out.push({ field, message });
      }
    }
    if (error.children?.length) collect(error.children, field, out);
  }
  return out;
}

export function validationExceptionFactory(errors: ValidationError[]): AppException {
  return new AppException(400, 'VALIDATION_ERROR', 'Проверьте заполненные поля', collect(errors));
}
