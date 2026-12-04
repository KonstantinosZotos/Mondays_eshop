import type { Address, AddressInput } from '@mondays/api'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormErrors, PrimaryButton, TextField } from '../../components/forms'
import type { FieldError } from '../../lib/auth'
import { errorFor, fieldErrors } from '../../lib/errors'
import type { PickedAddress } from '../../lib/places'
import { AddressSearch } from '../stores/AddressSearch'
import { formatAddress, useAddressActions } from './session'

type Location = Pick<
  AddressInput,
  'street' | 'street_number' | 'city' | 'postal_code' | 'latitude' | 'longitude'
>

function fromPicked(picked: PickedAddress): Location {
  return {
    street: picked.street,
    street_number: picked.streetNumber,
    city: picked.city,
    postal_code: picked.postalCode,
    latitude: picked.latitude,
    longitude: picked.longitude,
  }
}

/** Add a saved address, or change one. The street comes from the address search. */
export function AddressForm({ address, onDone }: { address?: Address; onDone: () => void }) {
  const { t } = useTranslation()
  const { create, update } = useAddressActions()
  const [location, setLocation] = useState<Location | null>(
    address && address.latitude !== null && address.longitude !== null
      ? {
          street: address.street,
          street_number: address.street_number,
          city: address.city,
          postal_code: address.postal_code,
          latitude: address.latitude,
          longitude: address.longitude,
        }
      : null,
  )
  const [searching, setSearching] = useState(!location)
  const [details, setDetails] = useState({
    floor: address?.floor ?? '',
    doorbell_name: address?.doorbell_name ?? '',
    label: address?.label ?? '',
    notes: address?.notes ?? '',
  })
  const [makeDefault, setMakeDefault] = useState(false)
  const [errors, setErrors] = useState<FieldError[]>([])
  const pending = create.isPending || update.isPending

  const detail = (name: keyof typeof details) => ({
    value: details[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setDetails({ ...details, [name]: e.target.value }),
    error: errorFor(errors, name),
  })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!location?.street_number) {
      return setErrors([{ message: t('setup.needsNumber') }])
    }
    const data = { ...location, ...details }
    try {
      if (address) await update.mutateAsync({ id: address.id, data })
      else await create.mutateAsync({ ...data, make_default: makeDefault })
      onDone()
    } catch (error) {
      setErrors(fieldErrors(error, t('app.error')))
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl bg-stone-50 p-4" noValidate>
      <FormErrors errors={errors} fields={['floor', 'doorbell_name', 'label', 'notes']} />
      {searching || !location ? (
        <AddressSearch
          label={t('account.address')}
          onPick={(picked) => {
            setLocation(fromPicked(picked))
            setSearching(false)
          }}
        />
      ) : (
        <div>
          <p className="text-sm font-semibold">{t('account.address')}</p>
          <p>
            {formatAddress(location)} {location.postal_code}{' '}
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="ml-1 text-sm font-semibold text-brand-700 underline"
            >
              {t('stores.change')}
            </button>
          </p>
          {!location.street_number && (
            <p role="alert" className="mt-1 text-sm text-amber-800">
              {t('setup.needsNumber')}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t('account.floor')} required {...detail('floor')} />
        <TextField label={t('account.doorbell')} required {...detail('doorbell_name')} />
      </div>
      <TextField
        label={t('account.label')}
        placeholder={t('account.labelPlaceholder')}
        {...detail('label')}
      />
      <TextField label={t('account.courierNotes')} {...detail('notes')} />
      {!address && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={makeDefault}
            onChange={(e) => setMakeDefault(e.target.checked)}
            className="size-4"
          />
          {t('account.makeDefault')}
        </label>
      )}
      <div className="flex gap-3">
        <PrimaryButton pending={pending}>{t('account.saveAddress')}</PrimaryButton>
        <button
          type="button"
          onClick={onDone}
          className="rounded-full px-5 font-semibold text-stone-600 hover:bg-stone-200"
        >
          {t('account.cancel')}
        </button>
      </div>
    </form>
  )
}
