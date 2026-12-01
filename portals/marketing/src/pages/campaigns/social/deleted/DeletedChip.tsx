import { Chip } from '@mui/material';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { useTranslation } from '@duncit/app-settings';
import { channelLabel } from '../../labels';
import type { CampaignRow } from '../../queries';
import { useCampaignNumbers } from '../../rates';

/** Beside where a campaign stands: how many of its posts were taken down on the network. Nothing while all are up. */
export default function DeletedChip({ campaign: { channel, deleted_posts } }: Readonly<{ campaign: Pick<CampaignRow, 'channel' | 'deleted_posts'> }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  if (deleted_posts === 0) return null;
  const label = t('marketing.campaigns.social.deleted.badge', { count: deleted_posts, vars: { n: numbers.count(deleted_posts), network: channelLabel(t, channel) } });
  return <Chip size="small" color="error" variant="outlined" icon={<LinkOffIcon />} label={label} title={label} data-testid="campaign-deleted-chip" />;
}
