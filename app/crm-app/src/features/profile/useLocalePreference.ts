import { useState } from 'react';

import { CrmAppFeatureFlagsDocument, CrmAppSetMyLocaleDocument } from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { useLocaleStore } from '@/stores/locale.store';
import { errorMessage } from '@/utils/errors';

/** The portal's LANGUAGE_PREFERENCE_FLAG (@duncit/app-settings, which React Native cannot import). */
const LANGUAGE_PREFERENCE_FLAG = 'language_preference';
const NO_VARS = {};

/**
 * Change the reader's language and keep it on their account.
 *
 * Offered only while the language_preference flag is on and the platform has
 * at least two active languages, as in the portal. The app switches first and
 * the write follows: the person asking for it is looking at a screen they
 * cannot read, so a failed write must not keep it that way.
 */
export function useLocalePreference() {
  const { t } = useTranslation();
  const locale = useLocaleStore((s) => s.locale);
  const locales = useLocaleStore((s) => s.locales);
  const flags = useGqlQuery(CrmAppFeatureFlagsDocument, NO_VARS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enabled = (flags.data?.publicFeatureFlags ?? []).some(
    (flag) => flag.key === LANGUAGE_PREFERENCE_FLAG && flag.enabled,
  );

  const change = async (code: string) => {
    setSaved(false);
    setError(null);
    setSaving(true);
    try {
      await useLocaleStore.getState().setLocale(code);
      await gqlRequest(CrmAppSetMyLocaleDocument, { locale: code });
      useAuthStore.setState(({ user }) => ({ user: user && { ...user, locale: code } }));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, t('shell.profile.languageSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return { offered: enabled && locales.length >= 2, locale, locales, change, saving, saved, error };
}
