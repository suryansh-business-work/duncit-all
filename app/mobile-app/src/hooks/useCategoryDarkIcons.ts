import { useEffect, useMemo } from 'react';
import { categoryTileIcon, type CreatePodCategoryIconSource } from '@duncit/utils';

import { useEffectiveScheme } from '@/hooks/useEffectiveScheme';
import { useCategoryDarkIconsStore } from '@/stores/category-dark-icons.store';

export interface CategoryDarkIcons {
  /**
   * The icon to draw for a category IN PLACE of its own `icon`: its dark-mode
   * icon in dark mode, or on an accent fill (`onAccent`, a selected tile) in
   * either mode. Undefined = draw `icon`.
   */
  of: (id: string, onAccent?: boolean) => string | undefined;
  /** The same for the "All" tab. */
  all: (onAccent?: boolean) => string | undefined;
}

/**
 * Admin › Categories' dark-mode icons. Until they arrive, when the server is
 * older than them, or where the admin left one blank, the chip keeps `icon`.
 * mWeb twin: hooks/useCategoryDarkIcons.
 */
export function useCategoryDarkIcons(): CategoryDarkIcons {
  const data = useCategoryDarkIconsStore((s) => s.data);
  const fetch = useCategoryDarkIconsStore((s) => s.fetch);
  const dark = useEffectiveScheme() === 'dark';

  useEffect(() => {
    fetch();
  }, [fetch]);

  return useMemo(() => {
    const byId = new Map(
      (data?.categories ?? []).flatMap((c) => (c.icon_dark ? [[c.id, c.icon_dark] as const] : [])),
    );
    const allDark = data?.branding?.home_all_vibe_icon_dark_url || undefined;
    return {
      of: (id, onAccent = false) => (dark || onAccent ? byId.get(id) : undefined),
      all: (onAccent = false) => (dark || onAccent ? allDark : undefined),
    };
  }, [data, dark]);
}

/** A category picker tile's icon: this app's dark-mode / on-accent icon of the
 * level the icon belongs to, else the admin icon (rules: categoryTileIcon). */
export function useCategoryTileIcon(icons: readonly CreatePodCategoryIconSource[]) {
  const { of } = useCategoryDarkIcons();
  return useMemo(() => categoryTileIcon(icons, of), [icons, of]);
}
