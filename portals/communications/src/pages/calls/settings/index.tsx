import { Stack } from '@mui/material';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
// The Tech console's Environment Variables editor, pinned to one category — the
// same editor MSG91 Settings uses, so the keys have one home (see that page).
import EnvVariablesTab from '../../../../../tech/src/pages/environment/EnvVariablesTab';
import EnvAccessGate from '../../../../../tech/src/pages/environment/access-gate';

type CarrierTab = 'vobiz' | 'twilio';

const CATEGORY: Readonly<Record<CarrierTab, string>> = { vobiz: 'VOBIZ', twilio: 'TWILIO' };

/**
 * Calls › Carrier Settings: the VOBIZ and TWILIO categories of Environment
 * Variables, one tab each (`?selectedtab=`), behind the same emailed root-admin
 * code. What this console may do with the keys is decided by the server.
 */
export default function CallSettingsPage() {
  const { t } = useTranslation();
  const items: DuncitTabItem<CarrierTab>[] = [
    { value: 'vobiz', label: t('crm.call.providerVobiz') },
    { value: 'twilio', label: t('crm.call.providerTwilio') },
  ];
  const tabs = useTabParam<CarrierTab>({ items, fallback: 'vobiz' });

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('tech.calls.settingsTitle')} subtitle={t('tech.calls.settingsSubtitle')} />
      <DuncitTabs {...tabs} aria-label={t('tech.calls.settingsTabs')} />
      <EnvAccessGate>
        {/* Keyed so switching carriers starts the editor fresh. */}
        <EnvVariablesTab key={tabs.value} category={CATEGORY[tabs.value]} />
      </EnvAccessGate>
    </Stack>
  );
}
