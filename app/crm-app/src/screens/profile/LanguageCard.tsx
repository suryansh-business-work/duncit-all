import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { OptionPicker } from '@/components/OptionPicker';
import { useLocalePreference } from '@/features/profile/useLocalePreference';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';

/**
 * The language the app and every console show this person. Nothing is drawn
 * until it can be changed: the flag is on and there are two languages or more.
 */
export function LanguageCard() {
  const { t } = useTranslation();
  const language = useLocalePreference();
  if (!language.offered) return null;

  // The endonym leads, so someone in a script they cannot read finds their own language.
  const options = language.locales.map((locale) => ({
    value: locale.code,
    label:
      locale.english_label && locale.english_label !== locale.label
        ? `${locale.label} (${locale.english_label})`
        : locale.label,
  }));

  return (
    <Card title={t('mweb.common.language')} testID="profile-language">
      <OptionPicker
        label={t('mweb.common.language')}
        value={language.locale}
        options={options}
        onChange={(code) =>
          fireAndForget(language.change(code), logs.crmApp, 'crm-app/LanguageCard', 'change')
        }
        testID="profile-language-picker"
      />
      <Text color="$muted" fontSize="$2">
        {t('mweb.common.languageHint')}
      </Text>
      <Text role="status" aria-live="polite" color="$success" fontWeight="600">
        {language.saved ? t('mweb.common.languageSaved') : null}
      </Text>
      {language.error ? (
        <TabAlert tone="danger" testID="language-error">
          {language.error}
        </TabAlert>
      ) : null}
    </Card>
  );
}
