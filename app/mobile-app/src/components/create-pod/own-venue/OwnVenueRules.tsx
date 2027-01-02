import { ownVenueRuleKeys } from '@duncit/utils';

import { WarningBanner } from '@/components/WarningBanner';
import { useTranslation } from '@/hooks/useTranslation';

/** What using an own venue means, said before the host types it: who runs it,
 * what is not sent, Duncit's review and where the money goes. mWeb twin. */
export function OwnVenueRules({ pct }: Readonly<{ pct: number | null | undefined }>) {
  const { t } = useTranslation();
  return (
    <WarningBanner
      testID="own-venue-warning"
      title={t('mweb.createPod.ownVenue.rules.title')}
      text={ownVenueRuleKeys(pct).map((key) => t(key, { vars: { pct: pct ?? 0 } }))}
    />
  );
}
