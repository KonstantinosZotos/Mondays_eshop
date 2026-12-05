import type { Inquiry } from '@mondays/api'
import { type FormEvent, useId, useState } from 'react'
import { Link } from 'react-router'

import { forms } from '../content/forms'
import { type Lang, localizedPath } from '../lib/paths'
import { CONTACT } from '../lib/site'
import { Rich } from './Rich'

type Kind = Inquiry['kind']
type Field = 'name' | 'email' | 'phone' | 'area' | 'message'

/** Which fields each form shows, and which of them must be filled. */
const FIELDS: Record<Kind, { field: Field; required: boolean }[]> = {
  contact: [
    { field: 'name', required: true },
    { field: 'email', required: true },
    { field: 'phone', required: false },
    { field: 'message', required: true },
  ],
  franchise: [
    { field: 'name', required: true },
    { field: 'email', required: true },
    { field: 'phone', required: true },
    { field: 'area', required: true },
    { field: 'message', required: false },
  ],
}

type State =
  | { step: 'filling' | 'sending' }
  | { step: 'error'; problem: 'tooMany' | 'failed' }
  | { step: 'sent' }

/**
 * The contact or franchise form. It is sent to the API from the browser
 * (the pages themselves are plain files). Empty fields are caught here, so
 * people aren't sent to the server for a typo; the server checks again.
 */
export function InquiryForm({ kind, lang }: { kind: Kind; lang: Lang }) {
  const t = forms[lang]
  const id = useId()
  const [state, setState] = useState<State>({ step: 'filling' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})

  if (state.step === 'sent') {
    return (
      <div className="form-sent" role="status">
        <h3>
          <Rich text={t.sentTitle[0]} /> <Rich text={t.sentTitle[1]} />
        </h3>
        <p>{t.sent[kind]}</p>
      </div>
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (field: string) => String(data.get(field) ?? '').trim()

    const found: Partial<Record<Field, string>> = {}
    for (const { field, required } of FIELDS[kind]) {
      if (required && !value(field)) found[field] = t.required
    }
    if (value('email') && !/^\S+@\S+\.\S+$/.test(value('email'))) found.email = t.badEmail
    setErrors(found)
    if (Object.keys(found).length) return

    const body: Inquiry = {
      kind,
      name: value('name'),
      email: value('email'),
      website: value('website'),
    }
    for (const { field } of FIELDS[kind]) body[field] = value(field)
    setState({ step: 'sending' })
    try {
      const response = await fetch('/api/v1/website/inquiries/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept-Language': lang },
        body: JSON.stringify(body),
      })
      if (response.ok) return setState({ step: 'sent' })
      if (response.status === 400) {
        const problems = (await response.json()) as Record<string, string[]>
        setErrors(Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, v[0]])))
        return setState({ step: 'filling' })
      }
      setState({ step: 'error', problem: response.status === 429 ? 'tooMany' : 'failed' })
    } catch {
      setState({ step: 'error', problem: 'failed' })
    }
  }

  return (
    <form className="inquiry-form" onSubmit={submit} noValidate>
      {FIELDS[kind].map(({ field, required }) => {
        const inputId = `${id}-${field}`
        const error = errors[field]
        const common = {
          id: inputId,
          name: field,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? `${inputId}-error` : undefined,
        }
        return (
          <div key={field} className={field === 'message' ? 'form-field form-wide' : 'form-field'}>
            <label htmlFor={inputId}>
              {t[field]} {!required && <span className="form-optional">{t.optional}</span>}
            </label>
            {field === 'message' ? (
              <textarea {...common} rows={5} maxLength={3000} />
            ) : (
              <input
                {...common}
                type={field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
                autoComplete={AUTOCOMPLETE[field]}
                maxLength={field === 'name' ? 100 : 120}
              />
            )}
            {error && (
              <p className="form-error" id={`${inputId}-error`}>
                {error}
              </p>
            )}
          </div>
        )
      })}

      {/* a trap for spam robots: hidden from people and screen readers */}
      <div className="form-trap" aria-hidden="true">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="form-wide form-footer">
        {state.step === 'error' && (
          <p className="form-error" role="alert">
            {t[state.problem]}{' '}
            {state.problem === 'failed' && <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>}
          </p>
        )}
        <button
          type="submit"
          className="pill pill-dark pill-big"
          disabled={state.step === 'sending'}
        >
          {state.step === 'sending' ? t.sending : `${t.send} →`}
        </button>
        <p className="form-privacy">
          {t.privacy} <Link to={localizedPath('legal/privacy', lang)}>{t.privacyLink}</Link>.
        </p>
      </div>
    </form>
  )
}

const AUTOCOMPLETE: Record<Field, string> = {
  name: 'name',
  email: 'email',
  phone: 'tel',
  area: 'address-level2',
  message: 'off',
}
