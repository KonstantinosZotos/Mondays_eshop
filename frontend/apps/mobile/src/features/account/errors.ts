import type { FieldError } from '@mondays/web'

/** Splits errors into the ones shown under a field and the ones about the whole form. */
export function splitErrors(errors: FieldError[], fields: readonly string[]) {
  const byField: Record<string, string> = {}
  const general: string[] = []
  for (const error of errors) {
    if (error.param && fields.includes(error.param)) byField[error.param] ??= error.message
    else general.push(error.message)
  }
  return { byField, general }
}
