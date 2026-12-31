import { getItem, setItem } from '@/services/secure-storage';
import type { PartnerStudioMode } from '@duncit/utils';
import type { StudioMode } from '@/utils/studio-mode';

const KEY = 'duncit.studio_mode';
/** The partner studio opened last: the one the sidebar leads with in User mode. */
const LAST_KEY = 'duncit.studio_last';
const VALID = new Set<StudioMode>(['USER', 'HOST', 'VENUE', 'ECOMM', 'CLUB']);

async function readMode(key: string): Promise<StudioMode | null> {
  const value = await getItem(key);
  return value && VALID.has(value as StudioMode) ? (value as StudioMode) : null;
}

/** Read the persisted studio mode, or null when none/invalid. */
export const getStudioMode = () => readMode(KEY);

/** The partner studio opened last on this device, or null. */
export async function getLastStudio(): Promise<PartnerStudioMode | null> {
  const last = await readMode(LAST_KEY);
  return last === 'USER' ? null : last;
}

export async function setStudioMode(mode: StudioMode): Promise<void> {
  await setItem(KEY, mode);
  if (mode !== 'USER') await setItem(LAST_KEY, mode);
}
