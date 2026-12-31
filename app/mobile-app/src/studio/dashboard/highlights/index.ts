import type { ComponentType } from 'react';

import type { StudioHomeId } from '@duncit/utils';
import { BrandHighlights } from './BrandHighlights';
import { ClubHighlights } from './ClubHighlights';
import type { HighlightsProps } from './HighlightsSection';
import { HostHighlights } from './HostHighlights';
import { VenueHighlights } from './VenueHighlights';

/** Each studio's "Key numbers" block. Gig Jobs has no figures of its own. */
export const HIGHLIGHTS: Readonly<Record<StudioHomeId, ComponentType<HighlightsProps>>> = {
  venue: VenueHighlights,
  host: HostHighlights,
  club: ClubHighlights,
  brand: BrandHighlights,
};
