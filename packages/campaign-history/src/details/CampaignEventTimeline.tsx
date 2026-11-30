import { Box, Stack, Typography } from '@mui/material';
import {
  campaignEventDevice,
  campaignEventPlace,
  campaignEventSource,
  campaignStory,
  type CampaignChannel,
  type CampaignRecipientLike,
  type CampaignStoryItem,
} from '@duncit/utils';
import { EventIcon } from '../parts/EventIcon';
import type { CampaignEventFields } from '../types';
import { useCampaignWords } from '../words';
import { CampaignLink } from './CampaignLink';

type Item = CampaignStoryItem<CampaignEventFields>;

/** The theme colour of each tone, for the dot of a step. */
const INK = { success: 'success.main', error: 'error.main', warning: 'warning.main', info: 'info.main', default: 'text.secondary' } as const;

function Step({ item, last }: Readonly<{ item: Item; last: boolean }>) {
  const { t, dateTime } = useCampaignWords();
  const { event } = item;
  const on = event ? [campaignEventDevice(event, t), campaignEventPlace(event)].filter(Boolean).join(' · ') : '';
  const source = event ? campaignEventSource(event, t) : '';
  return (
    <Box component="li" sx={{ display: 'flex', gap: 1.5 }} data-testid={`campaign-step-${item.kind}`}>
      <Stack aria-hidden sx={{ alignItems: 'center' }}>
        <Box sx={{ width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'action.hover', color: INK[item.view.tone] }}>
          <EventIcon kind={item.kind} fontSize="small" />
        </Box>
        {!last && <Box sx={{ flex: 1, minHeight: 12, borderLeft: 1, borderColor: 'divider' }} />}
      </Stack>
      <Box sx={{ minWidth: 0, pb: last ? 0 : 2 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {t(item.view.labelKey)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {[dateTime(item.at), on].filter(Boolean).join(' · ')}
        </Typography>
        {event?.url && <CampaignLink url={event.url} />}
        {source && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {source}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

interface Props {
  recipient: CampaignRecipientLike;
  events: readonly CampaignEventFields[];
  channel: CampaignChannel;
}

/**
 * Everything that happened between a campaign and one person, oldest first: each open, each
 * click and its link, with the time, the device, the place and where it was learned from.
 */
export function CampaignEventTimeline({ recipient, events, channel }: Readonly<Props>) {
  const { t } = useCampaignWords();
  const story = campaignStory(recipient, events, channel);
  if (story.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('campaignHistory.detail.storyEmpty')}
      </Typography>
    );
  }
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="campaign-timeline">
      {story.map((item, index) => (
        <Step key={item.id} item={item} last={index === story.length - 1} />
      ))}
    </Box>
  );
}
