import { useState, type ComponentType } from 'react';
import { YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { ApprovalsSection } from './approvals/ApprovalsSection';
import { FeedbackSection } from './feedback/FeedbackSection';
import { ReviewQrSection } from './links/ReviewQrSection';
import { OverviewSection } from './overview/OverviewSection';
import { ReputationTabs, type ReputationTab } from './ReputationTabs';
import { ReviewsSection } from './reviews/ReviewsSection';
import { SettingsSection } from './settings/SettingsSection';

const SECTIONS: Readonly<Record<ReputationTab, ComponentType<{ venueId: string }>>> = {
  overview: OverviewSection,
  reviews: ReviewsSection,
  approvals: ApprovalsSection,
  feedback: FeedbackSection,
  links: ReviewQrSection,
  settings: SettingsSection,
};

/** The picked venue's Reviews & ratings, one section at a time. */
function ReputationBody({ venueId }: Readonly<{ venueId: string }>) {
  const [tab, setTab] = useState<ReputationTab>('overview');
  const Section = SECTIONS[tab];
  return (
    <YStack gap={16}>
      <ReputationTabs value={tab} onChange={setTab} />
      <Section key={`${venueId}-${tab}`} venueId={venueId} />
    </YStack>
  );
}

/**
 * Venue Smart: Reviews & ratings (AI Reputation Management) — the Duncit and
 * Google ratings side by side but never mixed, Google reviews with replies the
 * venue approves, Duncit feedback and its complaints, review QR codes and the
 * settings. The same features as the Partners console and mWeb pages.
 */
export function ReputationScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('venueReputation.title')}
      testID="venue-smart-reputation-screen"
      on={isOn(VENUE_SMART_FLAGS.REPUTATION)}
    >
      {(venueId) => <ReputationBody venueId={venueId} />}
    </VenueSmartPage>
  );
}
