/**
 * Form building blocks. Each field has a visible label, its error is linked
 * to the input for screen readers (aria-describedby), and the right
 * `autoComplete` lets browsers and password managers fill it in.
 */
import { type InputHTMLAttributes, type ReactNode, useId } from 'react'

import type { FieldError } from '../lib/auth'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export function TextField({ label, error, hint, className = '', ...input }: TextFieldProps) {
  const id = useId()
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ')
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200 aria-invalid:border-red-600"
        {...input}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-stone-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

/** Errors about the whole form (not about a field shown on it). */
export function FormErrors({ errors, fields }: { errors: FieldError[]; fields: string[] }) {
  const general = errors.filter((error) => !error.param || !fields.includes(error.param))
  if (general.length === 0) return null
  return (
    <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
      {general.map((error) => (
        <p key={error.message}>{error.message}</p>
      ))}
    </div>
  )
}

export function PrimaryButton({
  children,
  pending,
  ...button
}: { children: ReactNode; pending?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="submit"
      disabled={pending || button.disabled}
      className="w-full rounded-full bg-brand-700 py-3 font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
      {...button}
    >
      {children}
    </button>
  )
}

/** A centred card for the login, signup and password pages. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <h1 className="mb-5 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  )
}
