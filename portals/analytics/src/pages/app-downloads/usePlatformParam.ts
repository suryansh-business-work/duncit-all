import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import type { DownloadPlatform } from './queries';

export const PLATFORM_PARAM = 'platform';
const PLATFORMS: readonly DownloadPlatform[] = ['ANDROID', 'IOS'];

export const parsePlatform = (value: string | null): DownloadPlatform | null =>
  PLATFORMS.find((platform) => platform === value) ?? null;

/** The platform the tables are narrowed to, kept in the URL (?platform=ANDROID|IOS); null for both. */
export function usePlatformParam() {
  const [params, setParams] = useSearchParams();
  const platform = parsePlatform(params.get(PLATFORM_PARAM));
  const choose = useCallback(
    (next: DownloadPlatform | null) =>
      setParams((prev) => {
        const out = new URLSearchParams(prev);
        if (next) out.set(PLATFORM_PARAM, next);
        else out.delete(PLATFORM_PARAM);
        return out;
      }),
    [setParams],
  );
  return { platform, choose };
}
