import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { BlogCard } from '../../components/BlogCard';
import { EmptyState } from '../../components/EmptyState';
import { STORE_BLOG_POSTS } from '../../graphql/blog';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** /blog: every live post of the store's own blog. */
export function BlogPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.blog.title'), t('ecommStore.blog.intro'));
  const { data, loading, error } = useQuery(STORE_BLOG_POSTS);
  const posts = data?.storeBlogPosts;
  return (
    <Stack sx={{ gap: { xs: '28px', md: '48px' } }}>
      <ShelfHeading title={t('ecommStore.blog.title')} description={t('ecommStore.blog.intro')} />
      {loading && !posts ? <PageSkeleton of="cards" /> : null}
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {posts?.length === 0 ? <EmptyState icon={<ArticleOutlinedIcon />} title={t('ecommStore.blog.emptyTitle')} body={t('ecommStore.blog.emptyBody')} /> : null}
      {posts && posts.length > 0 ? (
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', columnGap: '24px', rowGap: { xs: '40px', md: '56px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' } }}>
          {posts.map((post) => (
            <li key={post.id}>
              <BlogCard post={post} />
            </li>
          ))}
        </Box>
      ) : null}
    </Stack>
  );
}
