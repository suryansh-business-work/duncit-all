import type { PartnerStudioMode } from '@duncit/utils';

/**
 * The duncit.com/apps id each studio's Learnings are listed under — what
 * Support ticks in a Learning's `apps` and the `tutorials(app:)` filter reads.
 */
export const STUDIO_LEARNING_APP: Readonly<Record<PartnerStudioMode, string>> = {
  VENUE: 'venue',
  HOST: 'host',
  CLUB: 'club',
  ECOMM: 'brand',
};

/** The query param the studio tabs keep their choice in (`/learning?studio=venue`). */
export const LEARNING_STUDIO_PARAM = 'studio';
