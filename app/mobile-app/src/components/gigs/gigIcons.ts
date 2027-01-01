import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { gigCategoryIconKey, type GigCategoryIconKey } from '@duncit/utils';

export type GigIconName = ComponentProps<typeof MaterialIcons>['name'];

const ICONS: Record<GigCategoryIconKey, GigIconName> = {
  photo: 'photo-camera',
  food: 'restaurant',
  decor: 'brush',
  music: 'music-note',
  staff: 'groups',
  promo: 'campaign',
  tech: 'speaker',
  logistics: 'local-shipping',
  workshop: 'school',
  party: 'celebration',
  sports: 'sports-esports',
  other: 'work-outline',
};

/** The picture for a category, by its title. mWeb twin: @duncit/gig-jobs gigIcons. */
export const gigCategoryIcon = (title: string): GigIconName => ICONS[gigCategoryIconKey(title)];
