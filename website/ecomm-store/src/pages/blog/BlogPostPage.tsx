import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { BlogCard, BlogMeta } from '../../components/BlogCard';
import { Rail } from '../../components/rail';
import { RichHtml } from '../../components/RichHtml';
import { StoreImage } from '../../components/StoreImage';
import { STORE_BLOG_POST, type StoreBlogPost } from '../../graphql/blog';
import { useItemPicture } from '../../lib/itemPicture';
import { paths } from '../../lib/paths';
import { firstFilled } from '../../lib/text';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { NotFoundContent } from '../info/NotFoundPage';

/** The post itself: its words in a reading column under the whole cover. */
function Article({ post }: Readonly<{ post: StoreBlogPost }>) {
  const { wide } = useItemPicture(post);
  return (
    <Stack component="article" sx={{ maxWidth: 820, width: '100%', mx: 'auto', gap: '24px' }}>
      <BlogMeta post={post} />
      <Typography variant="h1">{post.title}</Typography>
      {post.excerpt ? <Typography sx={{ color: T.muted, fontSize: { xs: '1.125rem', md: '1.25rem' } }}>{post.excerpt}</Typography> : null}
      {wide ? (
        <Box sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, overflow: 'hidden' }}>
          <StoreImage src={wide} alt={post.image_alt} width={820} height={547} eager />
        </Box>
      ) : null}
      <Box sx={{ fontSize: '1.125rem', lineHeight: 1.7, '& h2': { typography: 'h3', mt: '32px', mb: '8px' } }}>
        <RichHtml html={post.content_html} />
      </Box>
    </Stack>
  );
}

/** /blog/:slug: one post, then the others to read next. */
export function BlogPostPage() {
  const { t } = useStoreT();
  // The route only matches an address that has one.
  const { slug } = useParams() as { slug: string };
  const { data, loading, error } = useQuery(STORE_BLOG_POST, { variables: { slug } });
  const post = data?.storeBlogPost;
  usePageSeo(firstFilled(post?.seo_title, post?.title), firstFilled(post?.seo_description, post?.excerpt));
  if (loading && !data) return <Loader label={t('ecommStore.common.loading')} />;
  if (error) return <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert>;
  if (!data?.storeBlogPost) return <NotFoundContent />;
  const others = data.storeBlogPosts.filter((other) => other.slug !== slug).slice(0, 3);
  return (
    <Stack sx={{ gap: { xs: '56px', md: '96px' } }}>
      <Article post={data.storeBlogPost} />
      {others.length > 0 ? (
        <Rail title={t('ecommStore.blog.readNext')} viewAll={paths.blog} cardWidth={{ xs: 280, md: 400 }} items={others.map((other) => ({ key: other.id, node: <BlogCard post={other} /> }))} />
      ) : null}
    </Stack>
  );
}
