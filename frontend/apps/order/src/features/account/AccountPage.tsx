import { type Address, ApiError } from '@mondays/api'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { FormErrors, PrimaryButton, TextField } from '../../components/forms'
import { ErrorState, LoadingState } from '../../components/states'
import { api } from '../../lib/api'
import type { FieldError } from '../../lib/auth'
import { errorFor, fieldErrors } from '@mondays/web'
import { PointsSection } from '../loyalty/PointsSection'
import { StampCardsSection } from '../loyalty/StampCardsSection'
import { MyOrders } from '../orders/MyOrders'
import { AddressForm } from './AddressForm'
import { RequireLogin } from './RequireLogin'
import {
  formatAddress,
  useAddressActions,
  useAddresses,
  logoutAndRestart,
  useProfile,
  useSetSession,
  useUpdateProfile,
} from './session'

export function AccountPage() {
  return (
    <RequireLogin>
      <AccountSections />
    </RequireLogin>
  )
}

function AccountSections() {
  const { t } = useTranslation()
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('account.myAccount')}</h1>
        <button
          type="button"
          onClick={() => void logoutAndRestart()}
          className="font-semibold text-brand-700 underline"
        >
          {t('account.logout')}
        </button>
      </div>
      <PointsSection Section={Section} />
      <StampCardsSection Section={Section} />
      <Section title={t('myOrders.title')}>
        <MyOrders />
      </Section>
      <ProfileSection />
      <AddressesSection />
      <DeleteAccountSection />
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200"
    >
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

// --- Profile ----------------------------------------------------------------------------

function ProfileSection() {
  const { t } = useTranslation()
  const profile = useProfile()
  if (profile.isPending) return <LoadingState />
  if (profile.isError) return <ErrorState onRetry={() => void profile.refetch()} />
  // A new key when the saved profile changes resets the form to it.
  return (
    <Section title={t('account.profile')}>
      <ProfileForm key={profile.dataUpdatedAt} {...profile.data} />
    </Section>
  )
}

function ProfileForm(initial: {
  email: string
  first_name: string
  last_name: string
  phone: string
}) {
  const { t } = useTranslation()
  const update = useUpdateProfile()
  const [form, setForm] = useState({
    first_name: initial.first_name,
    last_name: initial.last_name,
    phone: initial.phone,
  })
  const [errors, setErrors] = useState<FieldError[]>([])
  const [saved, setSaved] = useState(false)

  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm({ ...form, [name]: e.target.value })
      setSaved(false)
    },
    error: errorFor(errors, name),
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setErrors([])
    try {
      await update.mutateAsync(form)
      setSaved(true)
    } catch (error) {
      setErrors(fieldErrors(error, t('app.error')))
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormErrors errors={errors} fields={['first_name', 'last_name', 'phone']} />
      <p className="text-sm text-stone-600">
        {t('account.email')}: <strong>{initial.email}</strong>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('account.firstName')}
          autoComplete="given-name"
          {...field('first_name')}
        />
        <TextField
          label={t('account.lastName')}
          autoComplete="family-name"
          {...field('last_name')}
        />
      </div>
      <TextField label={t('account.phone')} type="tel" autoComplete="tel" {...field('phone')} />
      <div className="flex items-center gap-4">
        <div className="w-40">
          <PrimaryButton pending={update.isPending}>{t('account.save')}</PrimaryButton>
        </div>
        {saved && (
          <p role="status" className="text-sm text-brand-700">
            {t('account.saved')}
          </p>
        )}
      </div>
    </form>
  )
}

// --- Addresses --------------------------------------------------------------------------

function AddressesSection() {
  const { t } = useTranslation()
  const addresses = useAddresses()
  const { remove, makeDefault } = useAddressActions()
  const [editing, setEditing] = useState<Address | 'new' | null>(null)

  return (
    <Section title={t('account.addresses')}>
      {addresses.isPending && <LoadingState />}
      {addresses.data && addresses.data.length === 0 && editing === null && (
        <p className="mb-4 text-sm text-stone-600">{t('account.noAddresses')}</p>
      )}
      <ul className="space-y-3">
        {addresses.data?.map((address) =>
          editing !== 'new' && editing?.id === address.id ? (
            <li key={address.id}>
              <AddressForm address={address} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={address.id} className="rounded-2xl p-4 ring-1 ring-stone-200">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{address.label || formatAddress(address)}</p>
                {address.is_default && (
                  <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                    {t('account.default')}
                  </span>
                )}
              </div>
              <p className="text-sm text-stone-600">
                {address.label && `${formatAddress(address)} · `}
                {t('account.floorShort', { floor: address.floor })} · {address.doorbell_name}
              </p>
              <div className="mt-2 flex gap-4 text-sm font-semibold text-brand-700">
                <button type="button" className="underline" onClick={() => setEditing(address)}>
                  {t('account.edit')}
                </button>
                {!address.is_default && (
                  <button
                    type="button"
                    className="underline"
                    onClick={() => makeDefault.mutate(address.id)}
                  >
                    {t('account.makeDefault')}
                  </button>
                )}
                <button
                  type="button"
                  className="text-red-700 underline"
                  onClick={() =>
                    window.confirm(t('account.confirmDeleteAddress')) && remove.mutate(address.id)
                  }
                >
                  {t('account.delete')}
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      <div className="mt-4">
        {editing === 'new' ? (
          <AddressForm onDone={() => setEditing(null)} />
        ) : (
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="rounded-full px-5 py-2.5 font-semibold text-brand-700 ring-1 ring-brand-500 hover:bg-brand-50"
          >
            {t('account.addAddress')}
          </button>
        )}
      </div>
    </Section>
  )
}

// --- Delete account ---------------------------------------------------------------------

function DeleteAccountSection() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setSession = useSetSession()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    const { error, response } = await api.POST('/api/v1/accounts/me/delete/', {
      body: { password },
    })
    setPending(false)
    if (response.status === 204) {
      setSession({ type: 'anonymous' })
      return void navigate('/')
    }
    setErrors(fieldErrors(new ApiError(response.status, error), t('app.error')))
  }

  return (
    <Section title={t('account.deleteTitle')}>
      <p className="mb-4 text-sm text-stone-600">{t('account.deleteHint')}</p>
      {open ? (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormErrors errors={errors} fields={['password']} />
          <TextField
            label={t('account.confirmWithPassword')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errorFor(errors, 'password')}
          />
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-red-700 px-5 py-2.5 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {t('account.deleteForever')}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="font-semibold text-red-700 underline"
        >
          {t('account.deleteTitle')}
        </button>
      )}
    </Section>
  )
}
