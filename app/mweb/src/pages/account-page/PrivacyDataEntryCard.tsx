import PrivacyTipIcon from '@mui/icons-material/PrivacyTip';
import { useTranslation } from '@duncit/app-settings';
import SettingsRow from './SettingsRow';

/** Where tracking choices and the data download live. */
export const PRIVACY_PATH = '/account/privacy';

/** Profile Settings → Privacy & data: one row, the door to the screen. */
export default function PrivacyDataEntryCard() {
  const { t } = useTranslation();
  return (
    <SettingsRow
      testId="privacy-entry"
      icon={<PrivacyTipIcon />}
      title={t('privacy.page.title')}
      subtitle={t('privacy.page.entryHint')}
      to={PRIVACY_PATH}
    />
  );
}
