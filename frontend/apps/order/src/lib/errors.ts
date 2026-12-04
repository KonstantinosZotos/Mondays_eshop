import { ApiError } from '@mondays/api'

import type { FieldError } from './auth'

/**
 * Our API (Django REST Framework) answers 400 with errors per field:
 * {"floor": ["This field is required."], "non_field_errors": [...]}.
 * This turns them into the same list the forms use for allauth errors.
 */
export function fieldErrors(error: unknown, fallback: string): FieldError[] {
  if (
    error instanceof ApiError &&
    error.status === 400 &&
    error.body &&
    typeof error.body === 'object'
  ) {
    return Object.entries(error.body as Record<string, unknown>).flatMap(([param, messages]) =>
      (Array.isArray(messages) ? messages : [messages]).map((message) => ({
        message: String(message),
        param: param === 'non_field_errors' || param === 'detail' ? undefined : param,
      })),
    )
  }
  return [{ message: fallback }]
}

/** The first error for a field, if any. */
export function errorFor(errors: FieldError[], field: string): string | undefined {
  return errors.find((error) => error.param === field)?.message
}
