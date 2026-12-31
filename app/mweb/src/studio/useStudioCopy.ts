import { useMemo } from 'react';
import { createBundleTranslation } from '@duncit/app-settings';
import { STUDIO_APP_BUNDLE, VENUE_SMART_BUNDLE } from '@duncit/i18n';
import { useTranslation } from '../i18n/useTranslation';

/** The studio apps' own words; the server's copy still wins. */
const useStudioWords = createBundleTranslation({ ...STUDIO_APP_BUNDLE, ...VENUE_SMART_BUNDLE });
const OWN = /^(studioApp|venueSmart)\./;

/**
 * mWeb's translator with the studio apps' words behind it, so a studio's home
 * reads the same here as in its own app. They are bundled with the Studio
 * pages alone. Native twin: studio/i18n/useStudioCopy.
 */
export function useStudioCopy() {
  const member = useTranslation();
  const studio = useStudioWords();
  return useMemo(() => {
    const t: typeof member.t = (key, options) => (OWN.test(key) ? studio.t(key, options) : member.t(key, options));
    return { t };
  }, [member, studio]);
}
