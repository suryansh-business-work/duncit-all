import { useQuery } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import ListEditorPage from '../../components/ListEditorPage';
import RowMeta from '../../components/RowMeta';
import { useListEditor } from '../../components/useListEditor';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { storeLinks } from '../../lib/store-links';
import { DELETE_BLOG_POST, REORDER_BLOG_POSTS, SAVE_BLOG_POST, STORE_BLOG_POSTS, type StoreBlogPost } from '../../queries/blog';
import BlogForm from './blog-form';

const DOCS = { save: SAVE_BLOG_POST, remove: DELETE_BLOG_POST, reorder: REORDER_BLOG_POSTS, list: STORE_BLOG_POSTS };

/** The pet store's own blog. The marketing website's posts are another list, in the Website portal. */
export default function BlogPage() {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { data, loading, error } = useQuery(STORE_BLOG_POSTS, { fetchPolicy: 'cache-and-network' });
  const editor = useListEditor<StoreBlogPost>(DOCS);
  return (
    <ListEditorPage<StoreBlogPost>
      title={t('ecommPortal.nav.blog')}
      subtitle={t('ecommPortal.blog.subtitle')}
      addLabel={t('ecommPortal.blog.add')}
      emptyText={t('ecommPortal.blog.empty')}
      items={data?.storeAdminBlogPosts ?? []}
      loading={loading}
      error={error}
      editor={editor}
      deleteMessage={t('ecommPortal.pages.deleteMessage')}
      extraActions={<ViewOnStoreButton href={storeLinks.blog()} label={t('ecommPortal.blog.view')} />}
      getName={(post) => post.title}
      renderSecondary={(post) => (
        <RowMeta slug={post.slug} active={post.is_active}>
          {post.topic && <Chip size="small" variant="outlined" label={post.topic} />}
          <span>{formatDate(post.published_at)}</span>
        </RowMeta>
      )}
      renderForm={(props) => <BlogForm {...props} />}
      testId="blog-page"
    />
  );
}
