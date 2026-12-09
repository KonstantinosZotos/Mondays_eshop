import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import LoginScreen from '../app/login'
import SignupScreen from '../app/signup'
import { sessionToken } from '../lib/session'
import { fakeApi } from '../test/fakeApi'
import { user } from '../test/fixtures'
import { renderScreen } from '../test/render'
import { stored } from '../test/setup'

const LOGIN = 'POST /_allauth/app/v1/auth/login'

describe('logging in', () => {
  it('keeps the session token on the phone and sends it with the next requests', async () => {
    const sent = fakeApi({
      [LOGIN]: ({ body }) =>
        (body as { password: string }).password === 'right-password'
          ? {
              body: {
                status: 200,
                data: { user },
                meta: { is_authenticated: true, session_token: 'tok-123' },
              },
            }
          : {
              status: 400,
              body: { status: 400, errors: [{ message: 'Wrong password.', param: 'password' }] },
            },
    })
    await renderScreen(<LoginScreen />)

    await fireEvent.changeText(screen.getByLabelText('Email'), ' maria@example.com ')
    await fireEvent.changeText(screen.getByLabelText('Password'), 'right-password')
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(sent[0]?.body).toEqual({ email: 'maria@example.com', password: 'right-password' })
    expect(sessionToken.get()).toBe('tok-123')
    await waitFor(() => expect(stored.get('mondays.session')).toBe('tok-123')) // encrypted storage
  })

  it('shows a wrong password under the password field', async () => {
    fakeApi({
      [LOGIN]: () => ({
        status: 400,
        body: { status: 400, errors: [{ message: 'Wrong password.', param: 'password' }] },
      }),
    })
    await renderScreen(<LoginScreen />)

    await fireEvent.changeText(screen.getByLabelText('Email'), 'maria@example.com')
    await fireEvent.changeText(screen.getByLabelText('Password'), 'nope')
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Wrong password.')).toBeOnTheScreen()
    expect(router.back).not.toHaveBeenCalled()
  })

  it('shows the typed password with the eye, and hides it again', async () => {
    await renderScreen(<LoginScreen />)
    const password = screen.getByLabelText('Password')
    expect(password).toHaveProp('secureTextEntry', true)

    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', false)

    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password')).toHaveProp('secureTextEntry', true)
  })
})

describe('signing up', () => {
  it('asks for the emailed code next, in the language the customer uses', async () => {
    const sent = fakeApi({
      'POST /_allauth/app/v1/auth/signup': () => ({
        status: 401,
        body: {
          status: 401,
          data: { flows: [{ id: 'verify_email', is_pending: true }] },
          meta: { is_authenticated: false, session_token: 'flow-token' },
        },
      }),
    })
    await renderScreen(<SignupScreen />)

    await fireEvent.changeText(screen.getByLabelText('First name'), 'Maria')
    await fireEvent.changeText(screen.getByLabelText('Last name'), 'P')
    await fireEvent.changeText(screen.getByLabelText('Email'), 'maria@example.com')
    await fireEvent.changeText(screen.getByLabelText('Mobile phone'), '6912345678')
    await fireEvent.changeText(screen.getByLabelText('Password'), 'Coffee-lover-2026')
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/verify-email'))
    expect(sent[0]?.body).toMatchObject({
      first_name: 'Maria',
      phone: '6912345678',
      preferred_language: 'en',
    })
    expect(sessionToken.get()).toBe('flow-token') // the code step needs it
  })
})
