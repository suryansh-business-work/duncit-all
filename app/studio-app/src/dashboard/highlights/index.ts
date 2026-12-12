import type { ComponentType } from 'react';

import type { StudioAppId } from '@studio/variant/studioVariants';

import { BrandHighlights } from './BrandHighlights';
import { ClubHighlights } from './ClubHighlights';
import { HostHighlights } from './HostHighlights';
import { VenueHighlights } from './VenueHighlights';

/** Gig Jobs has no figures of its own: its home leads with its three ways in. */
const NoHighlights = () => null;

/** Each studio app's "At a glance" block. */
export const HIGHLIGHTS: Readonly<Record<StudioAppId, ComponentType>> = {
  venue: VenueHighlights,
  host: HostHighlights,
  club: ClubHighlights,
  brand: BrandHighlights,
  gig: NoHighlights,
};
