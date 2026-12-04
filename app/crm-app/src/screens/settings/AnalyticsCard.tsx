import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { useTranslation } from '@/hooks/useTranslation';
import { analyticsOn, useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';
import { ToggleRow } from './ToggleRow';

/**
 * Settings › Privacy: the usage-analytics switch, on once the notice was
 * acknowledged. Turning it off stops collection at once and deletes what was
 * waiting on the phone to be sent.
 */
export function AnalyticsCard() {
  const { t } = useTranslation();
  const on = useAnalyticsConsentStore(analyticsOn);
  const setOptedOut = useAnalyticsConsentStore((s) => s.setOptedOut);
  return (
    <Card title={t('crmApp.clickstream.settingsTitle')}>
      <ToggleRow
        id="settings-usage-analytics"
        label={t('crmApp.clickstream.settingLabel')}
        hint={t('crmApp.clickstream.settingHint')}
        value={on}
        onChange={(next) =>
          fireAndForget(setOptedOut(!next), logs.crmApp, 'crm-app/AnalyticsCard', 'setOptedOut')
        }
      />
    </Card>
  );
}
