import { useDateFormat } from '@duncit/app-settings';
import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';

import type { StoreBlogCard } from '../graphql/blog';
import { useItemPicture } from '../lib/itemPicture';
import { paths } from '../lib/paths';
import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';
import { StoreImage } from './StoreImage';

/** "Food, 2 min read, 27 Dec 2026", in the store's own date format. */
export function BlogMeta({ post }: Readonly<{ post: StoreBlogCard }>) {
  const { t } = useStoreT();
  const { formatDate } = useDateFormat();
  return (
    <Stack component="ul" direction="row" sx={{ listStyle: 'none', p: 0, m: 0, flexWrap: 'wrap', columnGap: '16px', color: T.subtle, fontSize: '0.9375rem' }}>
      {post.topic ? <Box component="li" sx={{ color: T.ctaInk, fontWeight: 600 }}>{post.topic}</Box> : null}
      <li>{t('ecommStore.blog.minutes', { count: post.minutes })}</li>
      <li>{formatDate(post.published_at)}</li>
    </Stack>
  );
}

/** A post as a card: its whole cover on sand, what it is about, and its title as the link. */
export function BlogCard({ post }: Readonly<{ post: StoreBlogCard }>) {
  const { wide } = useItemPicture(post);
  return (
    <Stack component="article" sx={{ position: 'relative', gap: '14px', height: '100%' }}>
      <Box sx={{ bgcolor: T.brandTint, borderRadius: { xs: `${T.radius.panel}px`, md: `${T.radius.card}px` }, overflow: 'hidden' }}>
        <StoreImage src={wide} alt={post.image_alt} width={600} height={400} />
      </Box>
      <BlogMeta post={post} />
      <Typography component="h3" sx={{ typography: 'h3', fontSize: { xs: '1.25rem', md: '1.4375rem' }, lineHeight: 1.25 }}>
        {/* The link covers the whole card, so the cover opens the post too. */}
        <Link component={RouterLink} to={paths.blogPost(post.slug)} color="inherit" underline="hover" sx={{ '&::after': { content: '""', position: 'absolute', inset: 0 } }}>
          {post.title}
        </Link>
      </Typography>
      <Typography sx={{ color: T.muted }}>{post.excerpt}</Typography>
    </Stack>
  );
}
