import type { useTranslation } from '@duncit/app-settings';
import type { SocialScheduledPost } from '../publish.queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** One line saying when: going out at, went out at, or not dated yet. */
export function whenLine(post: SocialScheduledPost, t: Translate, formatDateTime: (value: string) => string): string {
  if (post.published_at) return t('marketing.social.sentAt', { vars: { when: formatDateTime(post.published_at) } });
  if (post.scheduled_at) return t('marketing.social.goesOutAt', { vars: { when: formatDateTime(post.scheduled_at) } });
  return t('marketing.social.noDateYet');
}
