import type { HostVenueRequestUpdate } from '@duncit/utils';

import type { MobileHostVenueRequestFieldsFragment } from '@/generated/graphql/graphql';

/** The generated row as the shared rules read it: its kind as the plain value. */
export const toHostUpdate = (
  row: MobileHostVenueRequestFieldsFragment,
): HostVenueRequestUpdate => ({
  ...row,
  kind: `${row.kind}` as const,
});
