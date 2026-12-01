import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPostDetail } from '../queries';
import PostAiAnalysis from './PostAiAnalysis';
import PostComments from './PostComments';
import PostMetrics from './PostMetrics';

/** A post its account's sync read back: how it did against the account's usual, what the AI makes of it, and its comments. */
export default function PostDetailSections({ detail }: Readonly<{ detail: SocialPostDetail }>) {
  const { t } = useTranslation();
  const { post } = detail;
  return (
    <>
      <SectionCard title={t('marketing.social.comparedToAverage')} subtitle={t('marketing.postInsights.asSynced')}>
        <PostMetrics detail={detail} />
      </SectionCard>
      <PostAiAnalysis postId={post.id} analysis={post.ai_analysis} />
      <PostComments detail={detail} />
    </>
  );
}
