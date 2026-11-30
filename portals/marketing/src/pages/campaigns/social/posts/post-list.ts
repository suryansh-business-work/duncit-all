import { linksIn } from '../../shared/text-links';
import { newPost, type CampaignPostValues } from './post-values';

type Posts = readonly CampaignPostValues[];

/** The posts with the one at `index` a place earlier (-1) or later (1). */
export function moved(posts: Posts, index: number, by: -1 | 1): CampaignPostValues[] {
  const next = [...posts];
  next.splice(index + by, 0, ...next.splice(index, 1));
  return next;
}

/** The posts with a copy of the one at `index` after it: a new post, which goes out with the campaign. */
export const duplicated = (posts: Posts, index: number): CampaignPostValues[] => [
  ...posts.slice(0, index + 1),
  newPost({ ...posts[index], id: '', scheduled_at: '' }),
  ...posts.slice(index + 1),
];

export const without = (posts: Posts, key: string): CampaignPostValues[] => posts.filter((post) => post.key !== key);

/** The posts with this one written over, or at the end when it is new. */
export const put = (posts: Posts, post: CampaignPostValues): CampaignPostValues[] =>
  posts.some(({ key }) => key === post.key) ? posts.map((one) => (one.key === post.key ? post : one)) : [...posts, post];

/** The different links a post carries. */
export const linksOf = ({ text, first_comment }: Pick<CampaignPostValues, 'text' | 'first_comment'>): string[] => linksIn(`${text} ${first_comment}`);

/** How many different links the posts carry between them: each becomes one tracked link of the campaign. */
export const countLinks = (posts: Posts): number => new Set(posts.flatMap(linksOf)).size;
