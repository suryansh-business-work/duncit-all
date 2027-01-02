import LanguageIcon from '@mui/icons-material/LanguageRounded';
import { LANGUAGE_PREFERENCE_FLAG, useTranslation } from '@duncit/app-settings';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import LanguageSection from './LanguageSection';
import SettingsSheetRow from './SettingsSheetRow';

/** Language, shown only where there is a choice to make — the same rule as the
 * section it opens. Native twin: components/account/LanguageRow. */
export default function LanguageRow() {
  const { t, locale, locales } = useTranslation();
  const enabled = useFeatureFlag(LANGUAGE_PREFERENCE_FLAG);
  if (!enabled || locales.length < 2) return null;

  return (
    <SettingsSheetRow
      testId="settings-language"
      icon={<LanguageIcon />}
      title={t('mweb.common.language')}
      value={locales.find((option) => option.code === locale)?.label}
    >
      <LanguageSection />
    </SettingsSheetRow>
  );
}
