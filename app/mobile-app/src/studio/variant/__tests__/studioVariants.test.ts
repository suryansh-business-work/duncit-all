import { STUDIO_OPTION_LIST, type PartnerStudioMode } from '@duncit/utils';

import {
  STUDIO_APP_IDS,
  STUDIO_APP_OF_MODE,
  STUDIO_VARIANTS,
  studioVariantOf,
} from '../studioVariants';

it('registers an app for every studio of the shared catalogue, running that studio', () => {
  const modes = Object.keys(STUDIO_OPTION_LIST) as PartnerStudioMode[];
  expect(Object.keys(STUDIO_APP_OF_MODE).sort()).toEqual([...modes].sort());
  for (const mode of modes) expect(STUDIO_VARIANTS[STUDIO_APP_OF_MODE[mode]].mode).toBe(mode);
});

it('reads a build name whatever its case, and an unknown one as Venue Studio', () => {
  for (const id of STUDIO_APP_IDS) {
    expect(studioVariantOf(` ${id.toUpperCase()} `)).toBe(STUDIO_VARIANTS[id]);
  }
  expect(studioVariantOf(undefined)).toBe(STUDIO_VARIANTS.venue);
  expect(studioVariantOf('crm')).toBe(STUDIO_VARIANTS.venue);
});
