import type { HomeClub } from '@/hooks/useHomeFeed';
import type { Translate } from '@/i18n/fallback';

/** The club's photo: its first picture that is not a video, else null. */
export const clubImageUrl = (club: HomeClub): string | null =>
  club.club_feature_images_and_videos?.find((media) => media.type !== 'VIDEO')?.url ?? null;

/** "Gomti Nagar · 128 Members", each part only when the club has it. mWeb twin:
 * utils/clubMeta. */
export function clubMetaText(club: HomeClub, t: Translate): string {
  const members = club.followers_count ?? 0;
  let label = '';
  if (members === 1) label = t('mweb.home.membersOne');
  else if (members > 1) label = t('mweb.home.membersMany', { count: members });
  return [club.locality?.trim(), label].filter(Boolean).join(' · ');
}
