import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';
import { useLocaleStore } from '@/stores/locale.store';
import { LANGUAGE_PREFERENCE_FLAG, LanguageSection } from './LanguageSection';
import { SettingsSheetRow } from './SettingsSheetRow';

/** Language, shown only where there is a choice to make — the same rule as the
 * section it opens. mWeb twin: account-page/LanguageRow. */
export function LanguageRow() {
  const { t, locale } = useTranslation();
  const locales = useLocaleStore((s) => s.locales);
  const enabled = useFeatureFlag(LANGUAGE_PREFERENCE_FLAG);
  if (!enabled || locales.length < 2) return null;

  return (
    <SettingsSheetRow
      testID="settings-language"
      icon="language"
      title={t('mweb.common.language')}
      value={locales.find((option) => option.code === locale)?.label}
    >
      <LanguageSection />
    </SettingsSheetRow>
  );
}
