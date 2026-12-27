import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';

import { STORE_BANNERS, type StoreBanner } from '../../graphql/banners';
import { useBrowserState } from '../../lib/hydration';
import { logFailure } from '../../lib/log';
import { STORAGE_KEYS, readStoredJson, writeStored } from '../../lib/storage';

const NONE: StoreBanner[] = [];
/** Closed banners remembered on this device; older ones make room. */
const MAX_CLOSED = 50;

const readClosed = () => readStoredJson<string[]>(STORAGE_KEYS.closedBanners, []);

/** A path matches itself; one ending in a star matches every page under it. No pages means every page. */
export function isOnPage(pages: readonly string[], pathname: string): boolean {
  return pages.length === 0 || pages.some((page) => (page.endsWith('*') ? pathname.startsWith(page.slice(0, -1)) : pathname === page));
}

/** The live banners `wanted` picks, without the ones this shopper closed. A banner that cannot load is only missing. */
export function useBanners(wanted: (banner: StoreBanner) => boolean) {
  const { data, error } = useQuery(STORE_BANNERS);
  const [closed, setClosed] = useBrowserState<string[]>(readClosed, []);
  useEffect(() => {
    if (error) logFailure('banners', 'storeBanners')(error);
  }, [error]);
  const close = (id: string) => {
    const next = [...closed, id].slice(-MAX_CLOSED);
    writeStored(STORAGE_KEYS.closedBanners, JSON.stringify(next));
    setClosed(next);
  };
  const banners = (data?.storeBanners ?? NONE).filter((banner) => wanted(banner) && !(banner.dismissible && closed.includes(banner.id)));
  return { banners, close };
}
