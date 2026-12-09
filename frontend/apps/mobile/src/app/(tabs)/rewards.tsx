import { useTranslation } from 'react-i18next'

import { TabScreen } from '../../components/TabScreen'
import { Loading, Text } from '../../components/ui'
import { LoginPrompt } from '../../features/account/LoginPrompt'
import { useSession } from '../../features/account/session'

// Phase 3: points, stamp cards and coupons.
export default function RewardsTab() {
  const { t } = useTranslation()
  const { session } = useSession()
  return (
    <TabScreen title={t('tabs.rewards')}>
      {session.status === 'loading' ? (
        <Loading />
      ) : session.status === 'anonymous' ? (
        <LoginPrompt />
      ) : (
        <Text muted>{t('mobile.comingSoon')}</Text>
      )}
    </TabScreen>
  )
}
