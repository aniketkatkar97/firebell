import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isProblem, toProblem } from '@/api/problem';

/**
 * Maps problem+json `errors[]` onto form fields. Returns the remaining message for the form's
 * top-level error, or null if every error landed on a field.
 */
export function applyProblem<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): string | null {
  if (isProblem(error) && error.problem.errors?.length) {
    const unplaced: string[] = [];
    for (const e of error.problem.errors) {
      const name = e.path.join('.');
      if (fields.includes(name)) setError(name as Path<T>, { message: e.message });
      else unplaced.push(e.message);
    }
    return unplaced.length ? unplaced.join(' ') : null;
  }
  const p = toProblem(error);
  return p.detail ? `${p.title}. ${p.detail}` : p.title;
}

/** Text for a toast: what went wrong and what to do next. */
export function problemMessage(error: unknown): string {
  const p = toProblem(error);
  return p.detail ?? p.title;
}
