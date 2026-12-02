import { useMemo } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';

/**
 * Its own document, with errors ignored: a server older than the line icons
 * fails only this query, and the chips keep their pictures.
 */
export const CATEGORY_LINE_ICONS = gql`
  query CategoryLineIcons {
    categories {
      id
      line_icon_url
    }
    branding {
      home_all_vibe_line_icon_url
    }
  }
`;

interface LineIconsData {
  categories?: { id: string; line_icon_url?: string | null }[] | null;
  branding?: { home_all_vibe_line_icon_url?: string | null } | null;
}

export interface CategoryLineIcons {
  /** A category's one-colour line icon, or undefined to draw its picture. */
  of: (id: string) => string | undefined;
  /** The "All" chip's line icon, or undefined. */
  all?: string;
}

/**
 * The colour-theme redesign's one-colour category icons, drawn tinted to the
 * chip they sit in (see LineIcon). Native twin: useCategoryLineIcons.
 */
export function useCategoryLineIcons(): CategoryLineIcons {
  const { data } = useQuery<LineIconsData>(CATEGORY_LINE_ICONS, { fetchPolicy: 'cache-first', errorPolicy: 'ignore' });
  return useMemo(() => {
    const byId = new Map(
      (data?.categories ?? []).flatMap((c) => (c.line_icon_url ? [[c.id, c.line_icon_url] as const] : [])),
    );
    return {
      of: (id: string) => byId.get(id),
      all: data?.branding?.home_all_vibe_line_icon_url || undefined,
    };
  }, [data]);
}
