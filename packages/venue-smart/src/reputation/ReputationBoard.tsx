import { useMemo, type ComponentType } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { useToolTab, type ToolTabControl } from '../pos/shared/useToolTab';
import ApprovalsTab from './approvals/ApprovalsTab';
import { useReputationCopy } from './copy';
import FeedbackTab from './feedback/FeedbackTab';
import LinksTab from './links/LinksTab';
import OverviewTab from './overview/OverviewTab';
import { REPUTATION_SETTINGS } from './reputation.documents';
import ReviewsTab from './reviews/ReviewsTab';
import type { SectionProps } from './section.types';
import SettingsTab from './settings/SettingsTab';
import { useGoogleReturn, type GoogleReturn } from './useGoogleReturn';

type Section = 'overview' | 'reviews' | 'approvals' | 'feedback' | 'links' | 'settings';

const SECTIONS: readonly Section[] = ['overview', 'reviews', 'approvals', 'feedback', 'links', 'settings'];

const BODIES: Readonly<Record<Section, ComponentType<SectionProps>>> = {
  overview: OverviewTab,
  reviews: ReviewsTab,
  approvals: ApprovalsTab,
  feedback: FeedbackTab,
  links: LinksTab,
  settings: SettingsTab,
};

const TAB_PREFIX = 'reputation';

interface Props {
  venueId: string;
  /** The REPUTATION_AI flag; the venue's own AI switch is read here too. */
  aiFlag: boolean;
  tab?: ToolTabControl;
  googleReturn?: GoogleReturn;
}

/**
 * The picked venue's Reviews & ratings in six sections. The venue's settings
 * are read first: every section needs its AI switch (an AI button shows only
 * while the flag and that switch are both on) and the Review QR its place id.
 */
export default function ReputationBoard({ venueId, aiFlag, tab, googleReturn }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  useGoogleReturn(googleReturn);
  const items = useMemo(() => SECTIONS.map((value) => ({ value, label: t(`venueReputation.tabs.${value}`), testId: `reputation-tab-${value}` })), [t]);
  const tabs = useToolTab<Section>({ items, fallback: 'overview', control: tab });
  const { data, error, refetch } = useQuery(REPUTATION_SETTINGS, { variables: { venue_id: venueId } });
  const settings = data?.venueReputationSettings;
  const Body = BODIES[tabs.value];
  return (
    <Stack spacing={2} data-testid="reputation">
      <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('venueReputation.title')} searchable={false} variant="scrollable" allowScrollButtonsMobile />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        <LoadState loading={!settings} error={settings ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.settings')} testId="reputation-settings">
          {settings ? <Body venueId={venueId} settings={settings} ai={aiFlag && settings.ai_enabled} /> : null}
        </LoadState>
      </Box>
    </Stack>
  );
}
