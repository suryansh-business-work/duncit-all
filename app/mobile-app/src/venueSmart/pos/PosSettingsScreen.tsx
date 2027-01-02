import { useState } from 'react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { ActivitySection } from './ActivitySection';
import { ChoiceChips } from './ChoiceChips';
import { PosPage, PosScroll } from './PosPage';
import { RegisterSection } from './RegisterSection';
import { ShiftsSection } from './ShiftsSection';
import { StaffSection } from './StaffSection';
import { TaxNote } from './TaxNote';
import { TodaySection } from './TodaySection';

type Section = 'registers' | 'staff' | 'tax' | 'shifts' | 'today' | 'activity';

/** The copy each section's chip carries. */
const SECTION_KEYS: Readonly<Record<Section, string>> = {
  registers: 'venueSmartPos.register.heading',
  staff: 'venueSmartPos.staff.heading',
  tax: 'venueSmartPos.tax.title',
  shifts: 'venueSmartPos.settings.shifts',
  today: 'venueSmartPos.settings.today',
  activity: 'venueSmartPos.settings.activity',
};

/** The sections of POS settings; Today needs Reports on, as it does on the web. */
const sectionsFor = (reports: boolean): Section[] =>
  reports
    ? ['registers', 'staff', 'tax', 'shifts', 'today', 'activity']
    : ['registers', 'staff', 'tax', 'shifts', 'activity'];

function Settings({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const [section, setSection] = useState<Section>('registers');
  return (
    <PosScroll>
      <ChoiceChips
        testID="pos-settings-section"
        label={t('venueSmartPos.settings.tabsLabel')}
        choices={sectionsFor(isOn(VENUE_SMART_FLAGS.REPORTS)).map((value) => ({
          value,
          label: t(SECTION_KEYS[value]),
        }))}
        picked={[section]}
        onPick={setSection}
      />
      {section === 'registers' ? <RegisterSection venueId={venueId} /> : null}
      {section === 'staff' ? <StaffSection venueId={venueId} /> : null}
      {section === 'tax' ? <TaxNote venueId={venueId} /> : null}
      {section === 'shifts' ? <ShiftsSection venueId={venueId} /> : null}
      {section === 'today' ? <TodaySection venueId={venueId} /> : null}
      {section === 'activity' ? <ActivitySection venueId={venueId} /> : null}
    </PosScroll>
  );
}

/** Venue Smart: POS settings — the venue's tills and people, its shifts, today's sales and who did what. */
export function PosSettingsScreen() {
  const { t } = useTranslation();
  return (
    <PosPage title={t('venueSmart.more.posSettings')} testID="venue-smart-pos-settings-screen">
      {(venueId) => (
        <ScreenFooterProvider>
          <Settings venueId={venueId} />
        </ScreenFooterProvider>
      )}
    </PosPage>
  );
}
