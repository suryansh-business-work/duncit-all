import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { duplicated, moved, put, without } from './post-list';
import type { CampaignPostValues } from './post-values';

/** A way along the list: a place earlier, or a place later. */
export type Way = -1 | 1;

/** The button that writes a new post. What is removed leaves the keyboard there. */
export const ADD_POST_ID = 'campaign-post-add';
export const moveButtonId = (key: string, way: Way): string => `${key}-${way === 1 ? 'later' : 'earlier'}`;

/**
 * What can be done to a campaign's posts, each said aloud once it is done. A post
 * that moved keeps the keyboard on the button that moved it, or on the other one
 * at the end of the list.
 */
export function usePostList(posts: readonly CampaignPostValues[], onChange: (posts: CampaignPostValues[]) => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [said, setSaid] = useState('');
  const focusNext = useRef('');

  useEffect(() => {
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = '';
  }, [posts]);

  const become = (next: CampaignPostValues[], saying: string) => {
    onChange(next);
    setSaid(saying);
  };

  const keep = (post: CampaignPostValues) => {
    const next = put(posts, post);
    const n = next.findIndex(({ key }) => key === post.key) + 1;
    const changed = next.length === posts.length;
    become(next, changed ? t('marketing.campaigns.social.posts.changed', { vars: { n } }) : t('marketing.campaigns.social.posts.added', { vars: { n } }));
  };

  const duplicate = (index: number) => become(duplicated(posts, index), t('marketing.campaigns.social.posts.duplicated', { vars: { n: index + 2 } }));

  const move = (index: number, way: Way) => {
    const place = index + way;
    const atEnd = place === (way === 1 ? posts.length - 1 : 0);
    const back: Way = way === 1 ? -1 : 1;
    focusNext.current = moveButtonId(posts[index].key, atEnd ? back : way);
    become(moved(posts, index, way), t('marketing.campaigns.social.posts.moved', { vars: { n: place + 1, total: posts.length } }));
  };

  const remove = async (index: number) => {
    const n = index + 1;
    const agreed = await confirm({
      title: t('marketing.campaigns.social.posts.removeTitle', { vars: { n } }),
      message: t('marketing.campaigns.social.posts.removeText'),
      confirmLabel: t('marketing.campaigns.social.posts.remove'),
      cancelLabel: t('marketing.campaigns.confirm.goBack'),
      destructive: true,
    });
    if (!agreed) return;
    focusNext.current = ADD_POST_ID;
    become(without(posts, posts[index].key), t('marketing.campaigns.social.posts.removed', { vars: { n } }));
  };

  return { said, keep, duplicate, move, remove };
}
