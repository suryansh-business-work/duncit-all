import { ScrollView } from 'react-native';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { useTranslation } from '@/hooks/useTranslation';
import { DataExportCard } from './DataExportCard';
import { TrackingChoicesCard } from './TrackingChoicesCard';

/**
 * Profile Settings → Privacy & data: tracking choices and a copy of your data.
 * RN twin of mWeb's PrivacyPage (rule 27).
 */
export function PrivacyScreen() {
  const { t } = useTranslation();
  return (
    <StackScreen title={t('privacy.page.title')} testID="privacy-page">
      <ScrollView contentContainerStyle={{ ...PAGE_CONTENT, gap: spacing.lg }}>
        <RiseItem index={0}>
          <TrackingChoicesCard />
        </RiseItem>
        <RiseItem index={1}>
          <DataExportCard />
        </RiseItem>
      </ScrollView>
    </StackScreen>
  );
}
