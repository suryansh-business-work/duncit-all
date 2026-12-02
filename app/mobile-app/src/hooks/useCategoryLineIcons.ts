import { useEffect, useMemo } from 'react';

import { useCategoryLineIconsStore } from '@/stores/category-line-icons.store';

export interface CategoryLineIcons {
  /** A category's one-colour line icon, or undefined to draw its picture. */
  of: (id: string) => string | undefined;
  /** The "All" chip's line icon, or undefined. */
  all?: string;
}

/**
 * The category line icons, drawn tinted to the chip they sit in (VibeCategoryTab).
 * Until they arrive, or when the server cannot answer, every chip keeps its
 * picture. mWeb twin: hooks/useCategoryLineIcons.
 */
export function useCategoryLineIcons(): CategoryLineIcons {
  const data = useCategoryLineIconsStore((s) => s.data);
  const fetch = useCategoryLineIconsStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return useMemo(() => {
    const byId = new Map(
      (data?.categories ?? []).flatMap((c) =>
        c.line_icon_url ? [[c.id, c.line_icon_url] as const] : [],
      ),
    );
    return {
      of: (id: string) => byId.get(id),
      all: data?.branding?.home_all_vibe_line_icon_url || undefined,
    };
  }, [data]);
}
