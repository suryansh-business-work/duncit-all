import { gql } from '@/generated/graphql';

/**
 * The categories' dark-mode icons. A document of its own: a server older than
 * the field fails only this request, and every chip keeps its `icon`.
 * mWeb twin: hooks/useCategoryDarkIcons.
 */
export const CategoryDarkIconsDocument = gql(`
  query MobileCategoryDarkIcons {
    categories {
      id
      icon_dark
    }
    branding {
      home_all_vibe_icon_dark_url
    }
  }
`);
