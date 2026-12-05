import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRoutesStub } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { InquiryForm } from './InquiryForm'

function renderForm(kind: 'contact' | 'franchise', lang: 'el' | 'en' = 'el') {
  const Stub = createRoutesStub([
    { path: '/', Component: () => <InquiryForm kind={kind} lang={lang} /> },
  ])
  render(<Stub />)
}

function answer(status: number, body?: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body ? JSON.stringify(body) : null, { status })),
  )
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('the site forms', () => {
  it('sends a contact message and thanks the visitor', async () => {
    const user = userEvent.setup()
    const fetch = answer(201)
    renderForm('contact')

    await user.type(screen.getByLabelText('Ονοματεπώνυμο'), 'Μαρία')
    await user.type(screen.getByLabelText('Email'), 'maria@example.com')
    await user.type(screen.getByLabelText('Μήνυμα'), 'Γεια σας!')
    await user.click(screen.getByRole('button', { name: 'ΑΠΟΣΤΟΛΗ →' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Λάβαμε το μήνυμά σας')
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/website/inquiries/')
    expect(JSON.parse(init.body as string)).toEqual({
      kind: 'contact',
      name: 'Μαρία',
      email: 'maria@example.com',
      phone: '',
      message: 'Γεια σας!',
      website: '',
    })
  })

  it('points out empty fields before sending anything', async () => {
    const user = userEvent.setup()
    const fetch = answer(201)
    renderForm('franchise', 'en')

    await user.type(screen.getByLabelText('Email'), 'nikos@')
    await user.click(screen.getByRole('button', { name: 'SEND →' }))

    expect(fetch).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Full name')).toHaveAccessibleDescription('Please fill this in.')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Please check your email.')
    expect(screen.getByLabelText('Area you are interested in')).toBeInvalid()
    expect(screen.getByLabelText(/Message/)).toBeValid() // optional on this form
  })

  it('shows the server’s problems next to the fields', async () => {
    const user = userEvent.setup()
    answer(400, { email: ['Εισάγετε μια έγκυρη διεύθυνση email.'] })
    renderForm('contact')

    await user.type(screen.getByLabelText('Ονοματεπώνυμο'), 'Μαρία')
    await user.type(screen.getByLabelText('Email'), 'maria@example.c')
    await user.type(screen.getByLabelText('Μήνυμα'), 'Γεια')
    await user.click(screen.getByRole('button', { name: 'ΑΠΟΣΤΟΛΗ →' }))

    expect(await screen.findByText('Εισάγετε μια έγκυρη διεύθυνση email.')).toBeInTheDocument()
  })

  it('says so when too many messages were sent', async () => {
    const user = userEvent.setup()
    answer(429)
    renderForm('contact', 'en')

    await user.type(screen.getByLabelText('Full name'), 'Maria')
    await user.type(screen.getByLabelText('Email'), 'maria@example.com')
    await user.type(screen.getByLabelText('Message'), 'Hello')
    await user.click(screen.getByRole('button', { name: 'SEND →' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('try again later')
  })
})
