import { alpha, type Theme } from '@mui/material/styles';
import type { AppBuildRow } from '../queries';
import type { MobileStoreBuild, MobileStorePresence } from './queries';

/** Where a build stands on its store: live to everyone, with testers, or neither. */
export type StoreState = 'LIVE' | 'TESTING';

type StoreRow = Pick<AppBuildRow, 'build_no' | 'build_number' | 'app_env'>;
type StoreLists = Pick<MobileStorePresence, 'live' | 'testing'>;

/** The store names the build by its build number; ours also carry our own build_no when one matched. */
const isRow = (row: StoreRow) => (ref: MobileStoreBuild) =>
  (Boolean(ref.build_no) && ref.build_no === row.build_no) || (Boolean(row.build_number) && ref.build_number === row.build_number);

/**
 * Only a production build can be on a store, so a staging build that happens to
 * share a build number never lights up.
 */
export function storeStateOf(row: StoreRow, presence: StoreLists | null | undefined): StoreState | null {
  if (!presence || row.app_env !== 'PRODUCTION') return null;
  if (presence.live.some(isRow(row))) return 'LIVE';
  return presence.testing.some(isRow(row)) ? 'TESTING' : null;
}

/** Green for live, yellow for testers, with a bar on the left edge as the cue that is not colour alone. */
export const storeRowStyle = (theme: Theme, presence: StoreLists | null | undefined) => (row: StoreRow) => {
  const state = storeStateOf(row, presence);
  if (!state) return undefined;
  const color = state === 'LIVE' ? theme.palette.success.main : theme.palette.warning.main;
  return { backgroundColor: alpha(color, 0.12), boxShadow: `inset 4px 0 0 ${color}` };
};
