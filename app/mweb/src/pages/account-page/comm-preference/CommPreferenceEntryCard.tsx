import NotificationsIcon from '@mui/icons-material/NotificationsNoneRounded';
import { buildCommPreferenceLabels } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import SettingsRow from '../SettingsRow';

/** Where the three channels live. */
export const COMM_PREFERENCE_PATH = '/account/communication';

/**
 * Profile Settings → Communication Preferences: ONE row, not three cards.
 *
 * Profile Settings is a list of subjects, and "where Duncit messages you" is
 * one subject. Expanding it inline made the longest block on the page out of
 * the settings the fewest people change, and put a switch two scrolls above
 * the screen that owns the rest of that channel. The row is a door; everything
 * behind it is on the other side of it.
 */
export default function CommPreferenceEntryCard() {
  const { t } = useTranslation();
  const labels = buildCommPreferenceLabels(t);

  return (
    <SettingsRow
      testId="comm-preference-entry"
      icon={<NotificationsIcon />}
      title={labels.title}
      subtitle={labels.entryHint}
      to={COMM_PREFERENCE_PATH}
    />
  );
}
