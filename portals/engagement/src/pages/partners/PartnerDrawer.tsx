import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { ENGAGEMENT_PARTNER, type EngagementPartner, type IdVars, type PartnerData } from '../../lib/queries';
import { useEngagementFormat } from '../../lib/format';
import { KIND_LABEL } from '../../lib/labels';
import CallLogDialog from './CallLogDialog';
import ActivityTab from './detail/ActivityTab';
import CallsTab from './detail/CallsTab';
import IssuesTab from './detail/IssuesTab';
import OverviewTab from './detail/OverviewTab';
import PodsTab from './detail/PodsTab';
import { usePartnerCalls } from './detail/usePartnerCalls';

type DetailTab = 'overview' | 'pods' | 'activity' | 'issues' | 'calls';
const TAB_PREFIX = 'engagement-detail';

interface Props {
  /** The partner open in the drawer, from the URL; null when it is closed. */
  partnerId: string | null;
  onClose: () => void;
  /** A call was logged or started: the list re-reads the partner's row. */
  onChanged: () => void;
}

function PartnerBody({ partner, onChanged }: Readonly<{ partner: EngagementPartner; onChanged: () => void }>) {
  const { t } = useTranslation();
  const format = useEngagementFormat();
  const isBrand = partner.kind === 'BRAND';
  const [logging, setLogging] = useState(false);
  const calls = usePartnerCalls(partner.id, onChanged);
  const items = useMemo(
    () => [
      { value: 'overview' as const, label: t('engagement.detail.tabs.overview') },
      { value: 'pods' as const, label: isBrand ? t('engagement.detail.tabs.sales') : t('engagement.detail.tabs.pods') },
      { value: 'activity' as const, label: t('engagement.detail.tabs.activity') },
      { value: 'issues' as const, label: t('engagement.detail.tabs.issues') },
      { value: 'calls' as const, label: t('engagement.detail.tabs.calls') },
    ],
    [isBrand, t]
  );
  const tabs = useTabParam<DetailTab>({ items, fallback: 'overview', param: 'detail' });

  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('engagement.detail.tabsLabel')} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)} data-testid={`partner-tab-${tabs.value}`}>
        {tabs.value === 'overview' && (
          <OverviewTab
            partner={partner}
            format={format}
            starting={calls.starting}
            onRecordedCall={() => fireAndForget(calls.startRecorded(), logs.portal.engagement, 'PartnerDrawer', 'recordedCall')}
            onLogCall={() => setLogging(true)}
          />
        )}
        {tabs.value === 'pods' && <PodsTab partnerId={partner.id} isBrand={isBrand} format={format} />}
        {tabs.value === 'activity' && <ActivityTab partnerId={partner.id} format={format} />}
        {tabs.value === 'issues' && <IssuesTab partnerId={partner.id} format={format} />}
        {tabs.value === 'calls' && <CallsTab partnerId={partner.id} format={format} />}
      </Box>
      <CallLogDialog open={logging} name={partner.name} onSubmit={calls.log} onClose={() => setLogging(false)} />
    </Stack>
  );
}

/** Everything about one partner: who they are, their pods or sales, clickstream, logs and issues, and calls. */
export default function PartnerDrawer({ partnerId, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<PartnerData, IdVars>(ENGAGEMENT_PARTNER, {
    variables: { id: partnerId ?? '' },
    skip: !partnerId,
  });
  const partner = partnerId ? data?.engagementPartner : undefined;
  const none = t('engagement.none');

  return (
    <DetailsDrawer
      open={Boolean(partnerId)}
      size="lg"
      title={partner?.name ?? ''}
      subtitle={
        partner
          ? t('engagement.detail.subtitle', { vars: { kind: t(KIND_LABEL[partner.kind]), number: partner.ref_no || none, city: partner.city || none } })
          : undefined
      }
      closeLabel={t('engagement.detail.close')}
      onClose={onClose}
    >
      {/* A failed re-read after a call keeps the partner already shown. */}
      <QueryGuard loading={loading && !partner} error={partner ? undefined : error}>
        {() => partner && <PartnerBody key={partner.id} partner={partner} onChanged={onChanged} />}
      </QueryGuard>
    </DetailsDrawer>
  );
}
