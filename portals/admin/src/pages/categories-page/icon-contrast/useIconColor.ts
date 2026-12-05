import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import { isImageIcon } from './iconContrast';
import { readIconColor } from './readIconColor';

/**
 * - `none`: blank, an icon name or an emoji — nothing to measure.
 * - `loading`: the image is being read.
 * - `ready`: `color` is its average visible colour, or null when it is fully transparent.
 * - `error`: the image could not be read (broken link, or a host that refuses cross-origin reads).
 */
export type IconColorState =
  | { status: 'none' | 'loading' | 'error'; color: null }
  | { status: 'ready'; color: string | null };

const NONE: IconColorState = { status: 'none', color: null };

/** The average colour of the icon image at `value`, read in the browser. */
export function useIconColor(value: string): IconColorState {
  const url = value.trim();
  const measurable = isImageIcon(url);
  const [state, setState] = useState<IconColorState>(NONE);

  useEffect(() => {
    if (!measurable) {
      setState(NONE);
      return undefined;
    }
    let live = true;
    setState({ status: 'loading', color: null });
    readIconColor(url).then(
      (color) => {
        if (live) setState({ status: 'ready', color });
      },
      (error: unknown) => {
        logs.portal.admin.error('categories', 'useIconColor', { error, url });
        if (live) setState({ status: 'error', color: null });
      },
    );
    return () => {
      live = false;
    };
  }, [url, measurable]);

  return measurable ? state : NONE;
}
