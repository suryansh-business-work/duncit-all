import { recordModel, type WxRecord } from '../shared/wx.models';
import type { OccasionContent } from '../shared/wx.types';

export type WxOccasionDoc = WxRecord<OccasionContent>;

/** Its own collection: an App Occasion (occasion_themes) is never shown on a website, nor the other way round. */
export const WxOccasionModel = recordModel<OccasionContent>('WebsiteOccasion', 'website_occasions');

/**
 * The occasions the console offers, and which of them fall on another date
 * every year. Those cannot simply repeat: their dates are given year by year.
 */
export const OCCASION_TYPES = [
  { key: 'DIWALI', name: 'Diwali', movable: true },
  { key: 'HOLI', name: 'Holi', movable: true },
  { key: 'CHRISTMAS', name: 'Christmas', movable: false },
  { key: 'NEW_YEAR', name: 'New Year', movable: false },
  { key: 'INDEPENDENCE_DAY', name: 'Independence Day', movable: false },
  { key: 'REPUBLIC_DAY', name: 'Republic Day', movable: false },
  { key: 'VALENTINES_DAY', name: 'Valentine’s Day', movable: false },
  { key: 'RAKSHA_BANDHAN', name: 'Raksha Bandhan', movable: true },
  { key: 'EID', name: 'Eid', movable: true },
  { key: 'NAVRATRI', name: 'Navratri', movable: true },
  { key: 'FRIENDSHIP_DAY', name: 'Friendship Day', movable: true },
  { key: 'DUNCIT_ANNIVERSARY', name: 'Duncit Anniversary', movable: false },
  { key: 'CITY_CELEBRATION', name: 'City celebration', movable: false },
  { key: 'LOCAL_FESTIVAL', name: 'Local festival', movable: true },
  { key: 'CUSTOM', name: 'Custom occasion', movable: false },
] as const;

export type OccasionTypeKey = (typeof OCCASION_TYPES)[number]['key'];

export const isMovable = (key: string): boolean => OCCASION_TYPES.some((type) => type.key === key && type.movable);
export const isOccasionType = (key: string): boolean => OCCASION_TYPES.some((type) => type.key === key);
