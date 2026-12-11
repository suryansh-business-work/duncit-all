import { ScrollView } from 'react-native';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { hasPhoneFeatures } from '@/services/permissions';
import { useTranslation } from '@/hooks/useTranslation';
import { AppearanceCard } from '@/screens/appearance/AppearanceCard';
import { useFeaturesStore } from '@/stores/features.store';
import { AnalyticsCard } from './AnalyticsCard';
import { AppSecurityCard } from './AppSecurityCard';
import { AppUpdateCard } from './AppUpdateCard';
import { BuildChannelsCard } from './BuildChannelsCard';
import { CallLineCard } from './CallLineCard';
import { CallingCard } from './calling/CallingCard';
import { RecordingSourceCard } from './calling/RecordingSourceCard';
import { HomeScreenCard } from './HomeScreenCard';
import { PermissionsCard } from './PermissionsCard';
import { SyncCard } from './SyncCard';
import { ToggleRow } from './ToggleRow';

/**
 * The app's own settings, opened from More: the call features, the CRM call
 * line, light or dark, sign-in security, usage analytics, permissions, the home-screen dialer
 * icon, the caller-ID sync, the newest build and where builds are announced
 * (the portal's CRM Mobile App › Settings). The account and sign-out live on
 * More itself. The permissions, dialer icon and sync cards read the Android
 * call log, so an iPhone has the rest.
 */
export function SettingsScreen() {
  const { t } = useTranslation();
  const features = useFeaturesStore();
  const phone = hasPhoneFeatures();

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {phone ? (
        <Card title={t('crmApp.settings.calls')}>
          <ToggleRow
            id="feature-caller-id"
            label={t('crmApp.settings.callerId')}
            hint={t('crmApp.settings.callerIdHint')}
            value={features.callerId}
            onChange={(callerId) =>
              fireAndForget(
                features.set({ callerId }),
                logs.crmApp,
                'crm-app/SettingsScreen',
                'set',
              )
            }
          />
          <ToggleRow
            id="feature-auto-log"
            label={t('crmApp.settings.autoLog')}
            hint={t('crmApp.settings.autoLogHint')}
            value={features.autoLog}
            onChange={(autoLog) =>
              fireAndForget(features.set({ autoLog }), logs.crmApp, 'crm-app/SettingsScreen', 'set')
            }
          />
          <ToggleRow
            id="feature-recordings"
            label={t('crmApp.settings.recordings')}
            hint={t('crmApp.settings.recordingsHint')}
            value={features.recordings}
            onChange={(recordings) =>
              fireAndForget(
                features.set({ recordings }),
                logs.crmApp,
                'crm-app/SettingsScreen',
                'set',
              )
            }
          />
        </Card>
      ) : null}
      <CallLineCard />
      <AppearanceCard />
      <AppSecurityCard />
      <AnalyticsCard />
      {phone ? (
        <>
          <HomeScreenCard />
          <PermissionsCard />
          <CallingCard />
          <RecordingSourceCard />
          <SyncCard />
        </>
      ) : null}
      <AppUpdateCard />
      <BuildChannelsCard />
    </ScrollView>
  );
}
