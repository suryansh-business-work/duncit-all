import { useTranslation } from '@/hooks/useTranslation';

import { PosPage, PosScroll } from './PosPage';
import { RegisterSection } from './RegisterSection';
import { StaffSection } from './StaffSection';

/** Venue Smart: POS settings — the venue's tills and the people who work them. */
export function PosSettingsScreen() {
  const { t } = useTranslation();
  return (
    <PosPage title={t('venueSmart.more.posSettings')} testID="venue-smart-pos-settings-screen">
      {(venueId) => (
        <PosScroll>
          <RegisterSection venueId={venueId} />
          <StaffSection venueId={venueId} />
        </PosScroll>
      )}
    </PosPage>
  );
}
