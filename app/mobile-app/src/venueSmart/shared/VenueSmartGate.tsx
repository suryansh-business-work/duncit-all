import type { ReactNode } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * A Venue Smart screen's content while its feature is on; a calm "switched
 * off" note otherwise (a deep link or a stale screen can still land here).
 */
export function VenueSmartGate({ on, children }: Readonly<{ on: boolean; children: ReactNode }>) {
  const { t } = useTranslation();
  if (on) return <>{children}</>;
  return (
    <EmptyState
      testID="venue-smart-off"
      icon="toggle-off"
      title={t('venueSmart.off.title')}
      hint={t('venueSmart.off.body')}
    />
  );
}
