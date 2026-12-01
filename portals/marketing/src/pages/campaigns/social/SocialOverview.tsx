import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { ContentPanelProps } from '../registry';
import DeletedPosts from './deleted/DeletedPosts';
import FixList from './notice/FixList';
import { fixesOf } from './notice/fixes';
import { useNetwork } from './notice/useNetwork';
import AccountsTable from './overview/AccountsTable';
import LinksCard from './overview/LinksCard';
import PostsTable from './overview/PostsTable';
import ReadCard from './overview/ReadCard';
import SentimentCard from './overview/SentimentCard';
import TrendCards from './overview/TrendCards';
import { useSocialInsights } from './overview/useSocialInsights';
import SocialNotice from './SocialNotice';

function Insights({ campaignId, detail: { campaign } }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const { insights, loading, error } = useSocialInsights(campaign.channel, campaignId);
  const { network } = useNetwork(campaign.channel);

  return (
    <QueryGuard loading={loading} error={error} errorText={parseApiError(error, t('marketing.campaigns.social.read.failed'))}>
      {() =>
        insights && (
          <Stack spacing={2} data-testid="social-insights">
            <DeletedPosts insights={insights} />
            {network && <FixList network={network} fixes={fixesOf(network.missing, insights)} />}
            <ReadCard insights={insights} />
            <TrendCards trend={insights.trend} />
            <PostsTable posts={insights.posts} />
            <AccountsTable accounts={insights.accounts} />
            <LinksCard insights={insights} currency={campaign.stats.currency} />
            <SentimentCard sentiment={insights.sentiment} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}

/** What the network itself says of a campaign of posts. Before anything is out, only what has to be put right on the network. */
export default function SocialOverview(props: Readonly<ContentPanelProps>) {
  const { channel, stats } = props.detail.campaign;
  return stats.sent > 0 ? <Insights {...props} /> : <SocialNotice channel={channel} />;
}
