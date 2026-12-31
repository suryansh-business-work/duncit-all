import type { useTranslation } from '../i18n/useTranslation';
import type { CardClub } from './cardTypes';

/** The club's photo: its first picture that is not a video, else undefined. */
export const clubImageUrl = (club: Omit<CardClub, 'id'>): string | undefined =>
  club.club_feature_images_and_videos?.find((media) => media.type !== 'VIDEO')?.url;

/** "Gomti Nagar · 128 Members", each part only when the club has it. Native
 * twin: utils/club-format. */
export function clubMetaText(club: Omit<CardClub, 'id'>, t: ReturnType<typeof useTranslation>['t']): string {
  const members: number = club.followers_count ?? 0;
  let label = '';
  if (members === 1) label = t('mweb.home.membersOne');
  else if (members > 1) label = t('mweb.home.membersMany', { count: members });
  return [club.locality?.trim(), label].filter(Boolean).join(' · ');
}
