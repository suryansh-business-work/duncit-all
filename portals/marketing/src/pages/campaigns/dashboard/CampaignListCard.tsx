import { Link as RouterLink } from 'react-router';
import { Link, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { campaignPath, channelColor } from '../channels';
import type { CampaignRow } from '../queries';
import { ChannelIcon, StateChip } from '../shared/history';

interface Props {
  title: string;
  /** What the card says when there are none. */
  empty: string;
  campaigns: readonly CampaignRow[];
  /** The line under a campaign's name. */
  line: (campaign: CampaignRow) => string;
  testId: string;
}

/** A few campaigns, each opening its own page. */
export default function CampaignListCard({ title, empty, campaigns, line, testId }: Readonly<Props>) {
  return (
    <SectionCard title={title}>
      <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid={testId}>
        {campaigns.length === 0 && (
          <Typography component="li" variant="body2" sx={{ color: 'text.secondary' }}>
            {empty}
          </Typography>
        )}
        {campaigns.map((campaign) => (
          <Stack key={`${campaign.channel}-${campaign.id}`} component="li" direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <ChannelIcon channel={campaign.channel} color={channelColor(campaign.channel)} fontSize="small" />
            <Stack sx={{ flex: 1, minWidth: 0 }}>
              <Link component={RouterLink} to={campaignPath(campaign.channel, campaign.id)} variant="body2" noWrap sx={{ fontWeight: 'fontWeightBold' }}>
                {campaign.name}
              </Link>
              <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
                {line(campaign)}
              </Typography>
            </Stack>
            <StateChip state={campaign.state} />
          </Stack>
        ))}
      </Stack>
    </SectionCard>
  );
}
