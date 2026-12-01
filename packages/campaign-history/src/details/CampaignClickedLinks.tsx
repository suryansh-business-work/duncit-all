import { Box, Typography } from '@mui/material';
import { campaignClickedLinks, type CampaignEventLike } from '@duncit/utils';
import { useCampaignWords } from '../words';
import { CampaignLink } from './CampaignLink';

/** Every link somebody followed, with how often and when last; nothing when they followed none. */
export function CampaignClickedLinks({ events }: Readonly<{ events: readonly CampaignEventLike[] }>) {
  const { t, dateTime } = useCampaignWords();
  const links = campaignClickedLinks(events);
  if (links.length === 0) return null;
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }} data-testid="campaign-links">
      {links.map((link) => (
        <Box component="li" key={link.url}>
          <CampaignLink url={link.url} />
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {t('campaignHistory.detail.linkTimes', { count: link.clicks, vars: { last: dateTime(link.last_at) } })}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
