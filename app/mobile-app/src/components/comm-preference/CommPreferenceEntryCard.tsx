import { buildCommPreferenceLabels } from '@duncit/utils';

import { SettingsRow } from '@/components/account/SettingsRow';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  onPress: () => void;
}

/**
 * Profile Settings → Communication Preferences: ONE row, not three cards.
 * Tamagui twin of mWeb's CommPreferenceEntryCard (rule 27).
 *
 * Profile Settings is a list of subjects, and "where Duncit messages you" is
 * one subject. Expanding it inline made the longest block on the screen out of
 * the settings the fewest people change, and put a switch two scrolls above
 * the screen that owns the rest of that channel. The row is a door; everything
 * behind it is on the other side of it.
 */
export function CommPreferenceEntryCard({ onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = buildCommPreferenceLabels(t);

  return (
    <SettingsRow
      testID="comm-preference-entry"
      icon="notifications"
      title={labels.title}
      subtitle={labels.entryHint}
      onPress={onPress}
    />
  );
}
