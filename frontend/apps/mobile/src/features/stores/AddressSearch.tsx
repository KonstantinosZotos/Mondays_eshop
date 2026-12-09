/**
 * A search box with address suggestions as you type. It waits until the
 * customer pauses (300 ms) and has typed 3 letters, so we don't ask Google
 * for every keystroke.
 */
import { ApiError } from '@mondays/api'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { Text, TextField } from '../../components/ui'
import {
  newSearchSession,
  pickAddress,
  type PickedAddress,
  suggestAddresses,
} from '../../lib/places'
import { colors, radius, space } from '../../theme'

const PAUSE_MS = 300

export function AddressSearch({
  label,
  onPick,
  onEdit,
}: {
  label: string
  onPick: (address: PickedAddress) => void
  onEdit?: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [typed, setTyped] = useState('') // the text once the customer pauses
  const [session, setSession] = useState(newSearchSession)
  const [picking, setPicking] = useState(false)
  const [pickError, setPickError] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setTyped(text.trim()), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])

  const suggestions = useQuery({
    queryKey: ['places', session, typed],
    queryFn: () => suggestAddresses(typed, session),
    enabled: typed.length >= 3,
    staleTime: Infinity,
    retry: false,
  })

  async function pick(id: string, mainText: string) {
    setPicking(true)
    setPickError(false)
    try {
      onPick(await pickAddress(id, session))
      setText(mainText)
      setTyped('') // hide the suggestions
      setSession(newSearchSession()) // the search is over: the next one is billed anew
    } catch {
      setPickError(true)
    } finally {
      setPicking(false)
    }
  }

  const unavailable = suggestions.error instanceof ApiError && suggestions.error.status === 503
  return (
    <View>
      <TextField
        label={label}
        value={text}
        onChangeText={(value) => {
          setText(value)
          onEdit?.()
        }}
        placeholder={t('setup.addressPlaceholder')}
        autoCorrect={false}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        returnKeyType="search"
      />
      {(suggestions.isFetching || picking) && <ActivityIndicator color={colors.brand700} />}
      {suggestions.isError && (
        <Text size={14} style={{ color: colors.amber800, marginBottom: space.md }}>
          {t(unavailable ? 'setup.searchUnavailable' : 'setup.searchFailed')}
        </Text>
      )}
      {pickError && (
        <Text size={14} style={{ color: colors.amber800, marginBottom: space.md }}>
          {t('setup.searchFailed')}
        </Text>
      )}
      {typed.length >= 3 && suggestions.data && suggestions.data.length > 0 && (
        <View
          style={{
            backgroundColor: colors.white,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.stone200,
            marginBottom: space.lg,
          }}
        >
          {suggestions.data.map((suggestion, index) => (
            <Pressable
              key={suggestion.id}
              accessibilityRole="button"
              onPress={() => void pick(suggestion.id, suggestion.mainText)}
              style={({ pressed }) => ({
                padding: space.md,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.stone100,
                backgroundColor: pressed ? colors.brand50 : 'transparent',
              })}
            >
              <Text weight="semibold">{suggestion.mainText}</Text>
              {!!suggestion.secondaryText && (
                <Text size={14} muted>
                  {suggestion.secondaryText}
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}
