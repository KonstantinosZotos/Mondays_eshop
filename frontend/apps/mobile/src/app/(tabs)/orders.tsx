import { useTranslation } from 'react-i18next'

import { TabScreen } from '../../components/TabScreen'
import { Loading, Text } from '../../components/ui'
import { LoginPrompt } from '../../features/account/LoginPrompt'
import { useSession } from '../../features/account/session'

// Phase 2: the customer's orders and live tracking.
export default function OrdersTab() {
  const { t } = useTranslation()
  const { session } = useSession()
  return (
    <TabScreen title={t('tabs.orders')}>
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
