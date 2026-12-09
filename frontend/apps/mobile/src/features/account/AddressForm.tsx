/**
 * Adding an address (search it, then floor, doorbell...) or changing a saved
 * one's details. The street and point come from the address search, so they
 * always match a real place the stores can deliver to.
 */
import { type FieldError, errorFor, fieldErrors } from '@mondays/web'
import { router } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardAvoidingView, Platform, ScrollView, Switch, View } from 'react-native'

import { Button, FormErrors, Loading, Text, TextField } from '../../components/ui'
import type { PickedAddress } from '../../lib/places'
import { colors, space } from '../../theme'
import { AddressSearch } from '../stores/AddressSearch'
import { formatAddress, useAddressActions, useAddresses } from './addresses'

const FIELDS = ['label', 'floor', 'doorbell_name', 'notes'] as const

export function AddressForm({ id }: { id: string }) {
  const addresses = useAddresses()
  if (addresses.isPending) return <Loading />
  const existing = addresses.data?.find((a) => String(a.id) === id)
  return <Form existing={existing} />
}

function Form({
  existing,
}: {
  existing?: NonNullable<ReturnType<typeof useAddresses>['data']>[number]
}) {
  const { t } = useTranslation()
  const { create, update } = useAddressActions()
  const [picked, setPicked] = useState<PickedAddress | null>(null)
  const [form, setForm] = useState({
    label: existing?.label ?? '',
    floor: existing?.floor ?? '',
    doorbell_name: existing?.doorbell_name ?? '',
    notes: existing?.notes ?? '',
  })
  const [makeDefault, setMakeDefault] = useState(false)
  const [errors, setErrors] = useState<FieldError[]>([])
  const pending = create.isPending || update.isPending

  const field = (name: (typeof FIELDS)[number]) => ({
    value: form[name],
    onChangeText: (value: string) => setForm({ ...form, [name]: value }),
    error: errorFor(errors, name),
  })

  function save() {
    setErrors([])
    const done = {
      onSuccess: () => router.back(),
      onError: (error: unknown) => setErrors(fieldErrors(error, t('app.error'))),
    }
    if (existing) {
      update.mutate(
        { id: existing.id, ...form, ...(makeDefault ? { make_default: true } : {}) },
        done,
      )
    } else if (picked) {
      create.mutate(
        {
          ...form,
          street: picked.street,
          street_number: picked.streetNumber,
          city: picked.city,
          postal_code: picked.postalCode,
          latitude: picked.latitude,
          longitude: picked.longitude,
          make_default: makeDefault,
        },
        done,
      )
    } else {
      setErrors([{ message: t('mobile.findAddressFirst') }])
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg }}
      >
        <FormErrors
          messages={errors
            .filter((e) => !e.param || !FIELDS.includes(e.param as never))
            .map((e) => e.message)}
        />
        {existing ? (
          <Text weight="semibold" style={{ marginBottom: space.lg }}>
            {formatAddress(existing)} {existing.postal_code}
          </Text>
        ) : (
          <>
            <AddressSearch
              label={t('account.address')}
              onPick={setPicked}
              onEdit={() => setPicked(null)}
            />
            {picked && !picked.streetNumber && (
              <Text size={14} style={{ color: colors.amber800, marginBottom: space.md }}>
                {t('setup.needsNumber')}
              </Text>
            )}
          </>
        )}
        <TextField label={t('account.floor')} {...field('floor')} />
        <TextField label={t('account.doorbell')} {...field('doorbell_name')} />
        <TextField
          label={t('account.label')}
          placeholder={t('account.labelPlaceholder')}
          {...field('label')}
        />
        <TextField label={t('account.courierNotes')} {...field('notes')} />
        {!existing?.is_default && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.md,
              marginBottom: space.lg,
            }}
          >
            <Switch
              value={makeDefault}
              onValueChange={setMakeDefault}
              trackColor={{ true: colors.brand700 }}
              accessibilityLabel={t('account.makeDefault')}
            />
            <Text style={{ flex: 1 }}>{t('account.makeDefault')}</Text>
          </View>
        )}
        <Button
          title={t('account.saveAddress')}
          pending={pending}
          disabled={!existing && (!picked || !picked.streetNumber)}
          onPress={save}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
