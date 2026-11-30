import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { SocialAccount } from '../../../social-accounts-page/queries';
import { useCampaignNumbers } from '../../rates';
import type { ReviewRow } from '../../wizard/ReviewStep';
import { countLinks } from '../posts/post-list';
import type { SocialCampaignValues } from './social-campaign.types';

/** What the last step says of the campaign: what was chosen, and what it comes to. */
export function useSocialReview({ name, description, goal, account_ids, posts }: SocialCampaignValues, accounts: readonly SocialAccount[]) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const chosen = accounts.filter(({ id }) => account_ids.includes(id));
  const names = chosen.map((account) => account.name).join(', ');
  const followers = chosen.reduce((sum, account) => sum + account.followers, 0);

  const rows: ReviewRow[] = [
    { label: t('marketing.common.campaignName'), value: name },
    { label: t('marketing.campaigns.basics.description'), value: description || EM_DASH },
    { label: t('marketing.campaigns.social.goal.label'), value: goal || EM_DASH },
    { label: t('marketing.social.tabAccounts'), value: names || EM_DASH },
  ];
  const estimates: ReviewRow[] = [
    { label: t('marketing.campaigns.social.review.postsOut'), value: numbers.count(posts.length * chosen.length) },
    { label: t('marketing.campaigns.post.followers'), value: numbers.count(followers) },
    { label: t('marketing.campaigns.social.review.links'), value: numbers.count(countLinks(posts)) },
  ];

  return { rows, estimates, names };
}
