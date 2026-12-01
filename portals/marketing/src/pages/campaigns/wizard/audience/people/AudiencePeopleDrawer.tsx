import { useMemo } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { DetailsDrawer } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignChannel } from '../../../channels';
import type { CampaignAudienceCheck, CampaignAudiencePart } from '../../../queries';
import { useCampaignNumbers } from '../../../rates';
import type { AudienceValue } from '../audience';
import PeopleTable from './PeopleTable';

interface Props {
  channel: CampaignChannel;
  asked: Record<string, unknown>;
  /** Null while it is being asked again: somebody was just moved. */
  check: CampaignAudienceCheck | null;
  value: AudienceValue;
  onChange: (value: AudienceValue) => void;
  onClose: () => void;
}

/** A strip of its own: the page behind it may have one. */
const PARAM = 'selectedtab_people';

/** The people behind the audience check: who gets the campaign and who does not, to be taken out or added by hand. */
export default function AudiencePeopleDrawer({ channel, asked, check, value, onChange, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const items = useMemo(() => {
    const label = (name: string, count?: number) =>
      count === undefined ? name : t('marketing.campaigns.which.withCount', { vars: { label: name, n: numbers.count(count) } });
    return [
      { value: 'REACHED' as const, label: label(t('marketing.campaigns.audiencePeople.gets'), check?.reachable) },
      { value: 'LEFT_OUT' as const, label: label(t('marketing.campaigns.review.leftOut'), check ? check.total - check.reachable : undefined) },
    ];
  }, [check, numbers, t]);
  const tabs = useTabParam<CampaignAudiencePart>({ items, fallback: 'REACHED', param: PARAM });
  const forced = check?.forced ?? 0;

  return (
    <DetailsDrawer
      open
      size="lg"
      title={t('marketing.campaigns.audiencePeople.title')}
      subtitle={t('marketing.campaigns.audiencePeople.subtitle')}
      closeLabel={t('shell.common.close')}
      onClose={onClose}
    >
      <DuncitTabs {...tabs} idPrefix="audience-people" />
      <Box {...tabPanelProps('audience-people', tabs.value)} sx={{ pt: 2 }}>
        <Stack spacing={2}>
          {forced > 0 && (
            <Alert severity="warning" data-testid="forced-warning">
              {t('marketing.campaigns.audiencePeople.warning', { count: forced, vars: { n: numbers.count(forced) } })}
            </Alert>
          )}
          {tabs.value === 'LEFT_OUT' && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.campaigns.audiencePeople.lockedWhy')}
            </Typography>
          )}
          <PeopleTable key={tabs.value} channel={channel} part={tabs.value} asked={asked} value={value} onChange={onChange} />
        </Stack>
      </Box>
    </DetailsDrawer>
  );
}
