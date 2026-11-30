import { Box, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChannel } from '../../channels';
import PostSummary from '../posts/PostSummary';
import type { SocialCampaignValues } from '../social-campaign-form/social-campaign.types';

interface Props {
  channel: SocialChannel;
  values: Pick<SocialCampaignValues, 'posts' | 'when' | 'at'>;
}

/** Every post once more: when it goes, and what the network will make of it. */
export default function ReviewPosts({ channel, values: { posts, when, at } }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.social.tabPosts')}>
      <Stack component="ol" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="review-posts">
        {posts.map((post, index) => (
          <Box component="li" key={post.key}>
            <PostSummary channel={channel} post={post} n={index + 1} at={when === 'LATER' ? at : ''} />
          </Box>
        ))}
      </Stack>
    </SectionCard>
  );
}
