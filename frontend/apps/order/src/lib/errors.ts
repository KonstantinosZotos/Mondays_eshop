import { ApiError } from '@mondays/api'

import type { FieldError } from './auth'

/**
 * Our API (Django REST Framework) answers 400 with errors per field, nested
 * like the request: {"customer": {"email": ["Required."]}, "non_field_errors": [...]}.
 * This turns them into the list the forms use, with dotted names ("customer.email").
 */
export function fieldErrors(error: unknown, fallback: string): FieldError[] {
  if (error instanceof ApiError && error.status === 400 && isObject(error.body)) {
    return flatten(error.body, '')
  }
  return [{ message: fallback }]
}

function flatten(body: Record<string, unknown>, prefix: string): FieldError[] {
  return Object.entries(body).flatMap(([key, value]) => {
    const param =
      key === 'non_field_errors' || key === 'detail' ? prefix || undefined : prefix + key
    if (isObject(value)) return flatten(value, `${param}.`)
    return (Array.isArray(value) ? value : [value]).map((message) => ({
      message: String(message),
      param: param || undefined,
    }))
  })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The first error for a field, if any. */
export function errorFor(errors: FieldError[], field: string): string | undefined {
  return errors.find((error) => error.param === field)?.message
}
