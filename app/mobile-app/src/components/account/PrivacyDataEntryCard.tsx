import { useTranslation } from '@/hooks/useTranslation';
import { SettingsRow } from './SettingsRow';

interface Props {
  onPress: () => void;
}

/**
 * Profile Settings → Privacy & data: one row, the door to the screen where
 * tracking choices and the data download live. Tamagui twin of mWeb's
 * PrivacyDataEntryCard (rule 27).
 */
export function PrivacyDataEntryCard({ onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SettingsRow
      testID="privacy-entry"
      icon="privacy-tip"
      title={t('privacy.page.title')}
      subtitle={t('privacy.page.entryHint')}
      onPress={onPress}
    />
  );
}
