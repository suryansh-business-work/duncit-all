import { Chip, Stack } from '@mui/material';
import { campaignChannelKey, type CampaignChannel } from '@duncit/utils';
import { useTranslation } from './i18n';
import { ChannelIcon } from './parts/ChannelIcon';
import type { PersonCampaignSummary } from './types';

interface Props {
  /** How many campaigns there are in all, and on each channel the person has any on. */
  summary: PersonCampaignSummary;
  /** The one picked; null is all of them. */
  value: CampaignChannel | null;
  onChange: (channel: CampaignChannel | null) => void;
}

/** Every channel the person has campaigns on, with how many; one at a time, or all. */
export function ChannelFilter({ summary, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const look = (picked: boolean) => ({ size: 'small', color: picked ? 'primary' : 'default', variant: picked ? 'filled' : 'outlined', 'aria-pressed': picked }) as const;
  return (
    <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={t('campaignHistory.filter.label')} sx={{ flexWrap: 'wrap' }}>
      <Chip
        {...look(value === null)}
        label={t('campaignHistory.filter.all', { vars: { count: summary.campaigns } })}
        onClick={() => onChange(null)}
        data-testid="campaign-filter-ALL"
      />
      {summary.by_channel.map(({ channel, count }) => (
        <Chip
          key={channel}
          {...look(value === channel)}
          icon={<ChannelIcon channel={channel} />}
          label={t('campaignHistory.filter.one', { vars: { channel: t(campaignChannelKey(channel)), count } })}
          onClick={() => onChange(channel)}
          data-testid={`campaign-filter-${channel}`}
        />
      ))}
    </Stack>
  );
}
