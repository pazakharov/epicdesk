import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { getFieldErrors } from '../api/problems';

/**
 * Применяет `errors[].field` из Problem Details к полям react-hook-form.
 * Возвращает true, если хотя бы одна ошибка поля была сопоставлена известному полю.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields?: readonly Path<T>[],
): boolean {
  let applied = false;
  for (const item of getFieldErrors(error)) {
    const field = (item.field.includes('.') ? item.field.split('.').pop() : item.field) ?? item.field;
    if (fields && !fields.includes(field as Path<T>)) continue;
    setError(field as Path<T>, { type: 'server', message: item.message });
    applied = true;
  }
  return applied;
}
