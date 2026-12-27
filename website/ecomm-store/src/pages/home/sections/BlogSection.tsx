import { BlogCard } from '../../../components/BlogCard';
import { Rail } from '../../../components/rail';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import type { SectionProps } from './types';

/** BLOG: the latest posts of the store's own blog. */
export function BlogSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.posts.length === 0) return null;
  return (
    <Rail
      title={section.title || t('ecommStore.blog.title')}
      subtitle={section.subtitle}
      viewAll={paths.blog}
      cardWidth={{ xs: 280, md: 400 }}
      items={section.posts.map((post) => ({ key: post.id, node: <BlogCard post={post} /> }))}
    />
  );
}
