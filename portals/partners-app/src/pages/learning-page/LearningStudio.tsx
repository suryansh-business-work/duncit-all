import { useQuery } from '@apollo/client/react';
import { LEARNING_PAGE_SIZE, LearningWatch, useLearningList } from '@duncit/shell';
import { useTranslation } from '../../i18n';
import { PARTNER_LEARNINGS, type PartnerLearningsData } from './queries';

/** One studio's Learnings in Support's order: the shared player beside the playlist, a page at a time. */
export default function LearningStudio({ app }: Readonly<{ app: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch, fetchMore } = useQuery<PartnerLearningsData>(PARTNER_LEARNINGS, {
    variables: { app, page: 1, page_size: LEARNING_PAGE_SIZE },
  });
  const list = useLearningList({
    current: data?.tutorials,
    loading,
    error,
    refetch,
    fetchPage: (page) =>
      fetchMore({
        variables: { page },
        updateQuery: (previous, { fetchMoreResult }) => ({
          tutorials: { ...fetchMoreResult.tutorials, rows: [...previous.tutorials.rows, ...fetchMoreResult.tutorials.rows] },
        }),
      }),
  });

  return (
    <LearningWatch
      list={list}
      copy={{
        heading: t('partners.learning.playlistLabel'),
        nowPlaying: t('partners.learning.nowPlaying'),
        showMore: t('partners.learning.showMore'),
        loading: t('partners.learning.loading'),
        empty: t('partners.learning.empty'),
        progress: ({ done, remaining }) => t('partners.learning.progress', { vars: { done, remaining } }),
      }}
    />
  );
}
