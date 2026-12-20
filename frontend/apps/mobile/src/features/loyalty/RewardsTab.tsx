/**
 * The Rewards tab: the member card (a QR code with the member code, for the
 * stores later), points (balance, next reward, how they're earned, history)
 * and stamp cards. Logged out: how it works, and login.
 */
import type { components, PointsTransaction } from '@mondays/api'
import { formatDate, formatDateTime, formatPrice, toCents } from '@mondays/web'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { StampDots } from '../../components/StampDots'
import { TabScreen } from '../../components/TabScreen'
import { Button, ErrorState, Loading, Text } from '../../components/ui'
import { colors, radius, space } from '../../theme'
import { LoginPrompt } from '../account/LoginPrompt'
import { usePullRefresh, useRefreshOnFocus } from '../../lib/refresh'
import { useSession } from '../account/session'
import { useLoyaltyInfo, useMyPoints, usePointsHistory } from './queries'

export function RewardsTab() {
  const { t } = useTranslation()
  const { session } = useSession()
  const loggedIn = session.status === 'authenticated'
  const mine = useMyPoints()
  // Stamps and points arrive when an order is completed, while the tab may be
  // open in the background: reload whenever it's opened again, or pulled down.
  useRefreshOnFocus(mine.refetch, loggedIn)
  const pull = usePullRefresh(mine.refetch)
  return (
    <TabScreen
      title={t('tabs.rewards')}
      refreshing={pull.refreshing}
      onRefresh={loggedIn ? pull.onRefresh : undefined}
    >
      {session.status === 'loading' ? (
        <Loading />
      ) : session.status === 'anonymous' ? (
        <View style={{ gap: space.lg }}>
          <HowItWorks />
          <LoginPrompt />
        </View>
      ) : (
        <MyRewards />
      )}
    </TabScreen>
  )
}

/** For logged-out visitors: the programmes as they are set up in admin. */
function HowItWorks() {
  const { t, i18n } = useTranslation()
  const info = useLoyaltyInfo().data
  const money = (price: string) => formatPrice(toCents(price), 'EUR', i18n.language)
  const program = info?.program
  return (
    <Card>
      <Text>{t('mobile.rewardsLoggedOut')}</Text>
      {program && (
        <Text size={14} muted>
          {earningRules(program, t, money).join(' · ')}
        </Text>
      )}
      {info?.stamp_cards.map((card) => (
        <Text key={card.name} size={14} muted>
          {card.name}:{' '}
          {t('mobile.stampScheme', {
            required: card.stamps_required,
            rewards: card.rewards.join(', '),
          })}
        </Text>
      ))}
    </Card>
  )
}

function MyRewards() {
  const { t, i18n } = useTranslation()
  const mine = useMyPoints()
  if (mine.isPending) return <Loading />
  if (mine.isError) return <ErrorState onRetry={() => void mine.refetch()} />
  const {
    program,
    balance,
    balance_value,
    member_code,
    expires_on,
    points_to_next_reward,
    stamp_cards,
  } = mine.data
  const money = (price: string) => formatPrice(toCents(price), 'EUR', i18n.language)
  // Value 0 or maximum 0 in admin: points are only collected for now.
  const canRedeem =
    program !== null && Number(program.reward_value) > 0 && program.max_redeem_percent > 0

  if (!program && stamp_cards.length === 0) return <Text muted>{t('mobile.noRewards')}</Text>
  return (
    <View style={{ gap: space.lg }}>
      <Card>
        <Text weight="bold" size={17}>
          {t('points.memberCard')}
        </Text>
        <View style={{ alignItems: 'center', padding: space.md, backgroundColor: colors.white }}>
          <QRCode
            value={member_code}
            size={180}
            color={colors.stone900}
            backgroundColor={colors.white}
          />
          <Text
            weight="semibold"
            size={15}
            style={{ marginTop: space.sm, letterSpacing: 2 }}
            selectable
          >
            {member_code}
          </Text>
        </View>
      </Card>

      {program && (
        <Card>
          <Text weight="bold" size={17}>
            {t('points.title')}
          </Text>
          <Text weight="extrabold" size={32} style={{ color: colors.brand700 }}>
            {t('points.count', { count: balance })}
          </Text>
          {canRedeem && toCents(balance_value) > 0 && (
            <Text>{t('points.worth', { amount: money(balance_value) })}</Text>
          )}
          {canRedeem && points_to_next_reward !== null && (
            <Text size={14} muted>
              {t('points.toNext', {
                count: points_to_next_reward,
                amount: money(program.reward_value),
              })}
            </Text>
          )}
          {expires_on && (
            <Text size={14} muted>
              {t('points.expiresOn', { date: formatDate(expires_on, i18n.language) })}
            </Text>
          )}
          <Text size={14} muted>
            {earningRules(program, t, money).join(' · ')}
          </Text>
          <History latest={mine.data.history} count={mine.data.history_count} />
        </Card>
      )}

      {stamp_cards.length > 0 && (
        <Card>
          <Text weight="bold" size={17}>
            {t('stamps.title')}
          </Text>
          {stamp_cards.map((card) => {
            const left = card.stamps_required - card.stamps
            return (
              <View key={card.program_id} style={{ gap: space.sm, marginTop: space.sm }}>
                <Text weight="semibold">{card.name}</Text>
                <StampDots stamps={card.stamps} required={card.stamps_required} />
                <Text size={14}>
                  {left > 0
                    ? t('stamps.left', { count: left, rewards: card.rewards.join(', ') })
                    : t('stamps.full', { rewards: card.rewards.join(', ') })}
                </Text>
                {card.expires_on && (
                  <Text size={13} muted>
                    {t('stamps.expiresOn', { date: formatDate(card.expires_on, i18n.language) })}
                  </Text>
                )}
              </View>
            )
          })}
        </Card>
      )}
    </View>
  )
}

/** The latest changes; "Show more" loads the whole history, 10 at a time. */
function History({ latest, count }: { latest: PointsTransaction[]; count: number }) {
  const { t } = useTranslation()
  const all = usePointsHistory(count > latest.length)
  const rows = all.data ? all.data.pages.flatMap((page) => page.results) : latest
  if (rows.length === 0) return null
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.stone100,
        marginTop: space.sm,
        paddingTop: space.sm,
        gap: space.sm,
      }}
    >
      {rows.map((row, index) => (
        <HistoryRow key={index} row={row} />
      ))}
      {all.hasNextPage && (
        <Button
          variant="link"
          title={t('mobile.showMore')}
          pending={all.isFetchingNextPage}
          onPress={() => void all.fetchNextPage()}
        />
      )}
    </View>
  )
}

function HistoryRow({ row }: { row: PointsTransaction }) {
  const { t, i18n } = useTranslation()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <View style={{ flex: 1 }}>
        <Text size={14}>
          {t(`points.kinds.${row.kind}`)}
          {row.order_number ? ` · #${row.order_number}` : ''}
        </Text>
        <Text size={12} muted>
          {formatDateTime(row.created_at, i18n.language)}
        </Text>
      </View>
      <Text weight="bold" style={{ color: row.points > 0 ? colors.brand700 : colors.stone600 }}>
        {row.points > 0 ? `+${row.points}` : row.points}
      </Text>
    </View>
  )
}

function earningRules(
  program: components['schemas']['Program'],
  t: TFunction,
  money: (price: string) => string,
): string[] {
  const canRedeem = Number(program.reward_value) > 0 && program.max_redeem_percent > 0
  return [
    Number(program.points_per_euro) > 0 &&
      t('points.perEuro', { count: Number(program.points_per_euro) }),
    program.points_per_order > 0 && t('points.perOrder', { count: program.points_per_order }),
    ...program.item_rules.map((rule) =>
      t('points.perItem', { name: rule.name, count: rule.points_per_item }),
    ),
    canRedeem &&
      t('points.value', { count: program.reward_points, amount: money(program.reward_value) }),
  ].filter((rule): rule is string => Boolean(rule))
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: colors.white,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.stone200,
        padding: space.lg,
        gap: space.xs,
      }}
    >
      {children}
    </View>
  )
}
