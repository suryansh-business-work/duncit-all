import { useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTheme } from '@mui/material';
import { categoryTileIcon, type CreatePodCategoryIconSource } from '@duncit/utils';

/**
 * Its own document, with errors ignored: a server older than the dark-mode
 * icons fails only this query, and every chip keeps its `icon`.
 */
export const CATEGORY_DARK_ICONS = gql`
  query CategoryDarkIcons {
    categories {
      id
      icon_dark
    }
    branding {
      home_all_vibe_icon_dark_url
    }
  }
`;

interface DarkIconsData {
  categories?: { id: string; icon_dark?: string | null }[] | null;
  branding?: { home_all_vibe_icon_dark_url?: string | null } | null;
}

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
 * Admin › Categories' dark-mode icons; where the admin left one blank the chip
 * keeps `icon`. Native twin: useCategoryDarkIcons.
 */
export function useCategoryDarkIcons(): CategoryDarkIcons {
  const dark = useTheme().palette.mode === 'dark';
  const { data } = useQuery<DarkIconsData>(CATEGORY_DARK_ICONS, { fetchPolicy: 'cache-first', errorPolicy: 'ignore' });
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
