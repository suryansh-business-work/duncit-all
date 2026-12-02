import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';
import { needsDisclosure, useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';

const SCOPE = 'crm-app/AnalyticsNotice';

/**
 * The one-time usage-analytics notice, over every screen, the first time a
 * person is signed in on this phone: what is collected (screens, taps,
 * timing), what never is (field values, call content, WhatsApp messages), and
 * that Settings turns it off. Acknowledging it turns analytics on; nothing is
 * collected before. "Open Settings" acknowledges too and opens the switch.
 */
export function AnalyticsNotice() {
  const { t } = useTranslation();
  const open = useAnalyticsConsentStore(needsDisclosure);
  const acknowledge = useAnalyticsConsentStore((s) => s.acknowledge);
  if (!open) return null;

  const accept = (then?: () => void) =>
    fireAndForget(
      acknowledge().then(() => then?.()),
      logs.crmApp,
      SCOPE,
      'acknowledge',
    );

  return (
    <ConfirmDialog
      open
      title={t('crmApp.clickstream.noticeTitle')}
      message={t('crmApp.clickstream.noticeBody')}
      confirmLabel={t('crmApp.clickstream.acknowledge')}
      cancelLabel={t('crmApp.clickstream.openSettings')}
      onConfirm={() => accept()}
      onCancel={() =>
        accept(() => {
          if (navigationRef.isReady()) navigationRef.navigate('Settings');
        })
      }
      testID="analytics-notice"
    >
      <Text color="$muted">{t('crmApp.clickstream.noticeNever')}</Text>
      <Text color="$muted">{t('crmApp.clickstream.noticeOptOut')}</Text>
    </ConfirmDialog>
  );
}
