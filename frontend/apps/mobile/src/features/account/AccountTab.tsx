/**
 * The Account tab: the customer's details, saved addresses, language, the
 * legal pages, logout, and deleting the account (both app stores require
 * that apps with accounts offer it inside the app).
 */
import { type FieldError, errorFor, fieldErrors } from '@mondays/web'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Pressable, View } from 'react-native'

import { TabScreen } from '../../components/TabScreen'
import { Button, Loading, Text, TextField } from '../../components/ui'
import { chooseLanguage, type Language } from '../../i18n'
import { colors, radius, space } from '../../theme'
import { formatAddress, useAddressActions, useAddresses } from './addresses'
import { LoginPrompt } from './LoginPrompt'
import { useProfile, useUpdateProfile } from './profile'
import { useSession } from './session'

const SITE_URL = 'https://www.mondayscafe.gr'

export function AccountTab() {
  const { t } = useTranslation()
  const { session, logout } = useSession()
  return (
    <TabScreen title={t('tabs.account')}>
      <View style={{ gap: space.lg }}>
        {session.status === 'loading' && <Loading />}
        {session.status === 'anonymous' && <LoginPrompt />}
        {session.status === 'authenticated' && (
          <>
            <ProfileCard />
            <AddressesCard />
          </>
        )}
        <LanguageChoice />
        <LegalLinks />
        {session.status === 'authenticated' && (
          <>
            <Button title={t('account.logout')} variant="secondary" onPress={() => void logout()} />
            <Button
              title={t('account.deleteTitle')}
              variant="link"
              onPress={() => router.push('/delete-account')}
            />
          </>
        )}
      </View>
    </TabScreen>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.stone200,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      <Text weight="bold" size={17} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )
}

function ProfileCard() {
  const { t } = useTranslation()
  const profile = useProfile()
  if (!profile.data) return <Loading />
  return (
    <Card title={t('account.profile')}>
      <ProfileForm initial={profile.data} />
    </Card>
  )
}

function ProfileForm({
  initial,
}: {
  initial: { email: string; first_name: string; last_name: string; phone: string }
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
    onChangeText: (value: string) => {
      setForm({ ...form, [name]: value })
      setSaved(false)
    },
    error: errorFor(errors, name),
  })
  const save = () => {
    setErrors([])
    update.mutate(form, {
      onSuccess: () => setSaved(true),
      onError: (error) => setErrors(fieldErrors(error, t('app.error'))),
    })
  }
  return (
    <>
      <Text size={14} muted>
        {t('account.email')}: {initial.email}
      </Text>
      <TextField
        label={t('account.firstName')}
        autoComplete="given-name"
        {...field('first_name')}
      />
      <TextField label={t('account.lastName')} autoComplete="family-name" {...field('last_name')} />
      <TextField
        label={t('account.phone')}
        keyboardType="phone-pad"
        autoComplete="tel"
        {...field('phone')}
      />
      {errors
        .filter((e) => !e.param)
        .map((e) => (
          <Text key={e.message} size={14} style={{ color: colors.red700 }}>
            {e.message}
          </Text>
        ))}
      <Button title={t('account.save')} pending={update.isPending} onPress={save} />
      {saved && (
        <Text
          size={14}
          accessibilityLiveRegion="polite"
          style={{ color: colors.brand700, textAlign: 'center' }}
        >
          {t('account.saved')}
        </Text>
      )}
    </>
  )
}

function AddressesCard() {
  const { t } = useTranslation()
  const addresses = useAddresses()
  const { remove, makeDefault } = useAddressActions()
  return (
    <Card title={t('account.addresses')}>
      {addresses.isPending && <Loading />}
      {addresses.data?.length === 0 && <Text muted>{t('account.noAddresses')}</Text>}
      {addresses.data?.map((address) => (
        <View
          key={address.id}
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.stone100,
            paddingTop: space.sm,
            gap: 2,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Text weight="semibold" style={{ flexShrink: 1 }}>
              {address.label || formatAddress(address)}
            </Text>
            {address.is_default && (
              <Text
                size={12}
                weight="semibold"
                style={{
                  color: colors.brand800,
                  backgroundColor: colors.brand100,
                  borderRadius: radius.full,
                  paddingHorizontal: space.sm,
                  overflow: 'hidden',
                }}
              >
                {t('account.default')}
              </Text>
            )}
          </View>
          {!!address.label && <Text size={14}>{formatAddress(address)}</Text>}
          <Text size={14} muted>
            {t('account.floorShort', { floor: address.floor })} · {address.doorbell_name}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg }}>
            <Button
              variant="link"
              title={t('account.edit')}
              onPress={() => router.push(`/address/${address.id}`)}
              style={{ paddingHorizontal: 0 }}
            />
            {!address.is_default && (
              <Button
                variant="link"
                title={t('account.makeDefault')}
                onPress={() => makeDefault.mutate(address.id)}
                style={{ paddingHorizontal: 0 }}
              />
            )}
            <Button
              variant="link"
              title={t('account.delete')}
              style={{ paddingHorizontal: 0 }}
              onPress={() =>
                Alert.alert(t('account.confirmDeleteAddress'), formatAddress(address), [
                  { text: t('account.cancel'), style: 'cancel' },
                  {
                    text: t('account.delete'),
                    style: 'destructive',
                    onPress: () => remove.mutate(address.id),
                  },
                ])
              }
            />
          </View>
        </View>
      ))}
      <Button
        title={t('account.addAddress')}
        variant="secondary"
        onPress={() => router.push('/address/new')}
      />
    </Card>
  )
}

function LanguageChoice() {
  const { t, i18n } = useTranslation()
  const options: { language: Language; label: string }[] = [
    { language: 'el', label: t('mobile.greek') },
    { language: 'en', label: t('mobile.english') },
  ]
  return (
    <View>
      <Text weight="semibold" size={14} style={{ marginBottom: space.sm }}>
        {t('app.language')}
      </Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.sm }}>
        {options.map(({ language, label }) => {
          const selected = i18n.language === language
          return (
            <Pressable
              key={language}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => void chooseLanguage(language)}
              style={{
                paddingHorizontal: space.lg,
                paddingVertical: space.sm,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: selected ? colors.brand700 : colors.stone300,
                backgroundColor: selected ? colors.brand50 : colors.white,
              }}
            >
              <Text
                weight="semibold"
                style={{ color: selected ? colors.brand800 : colors.stone700 }}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** The website's legal pages, in the app's language, in an in-app browser. */
function LegalLinks() {
  const { t, i18n } = useTranslation()
  const page = (path: string) => `${SITE_URL}${i18n.language === 'en' ? '/en' : ''}/${path}`
  return (
    <View>
      <Text weight="semibold" size={14}>
        {t('footer.legal')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg }}>
        <Button
          variant="link"
          title={t('footer.privacy')}
          style={{ paddingHorizontal: 0 }}
          onPress={() => void WebBrowser.openBrowserAsync(page('legal/privacy'))}
        />
        <Button
          variant="link"
          title={t('footer.terms')}
          style={{ paddingHorizontal: 0 }}
          onPress={() => void WebBrowser.openBrowserAsync(page('legal/terms'))}
        />
      </View>
    </View>
  )
}
