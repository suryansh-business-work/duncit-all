import { gql } from '@/generated/graphql';

/**
 * The colour-theme redesign's one-colour category icons. A document of its own:
 * a server older than the field fails only this request, and the chips keep
 * their pictures. mWeb twin: hooks/useCategoryLineIcons.
 */
export const CategoryLineIconsDocument = gql(`
  query MobileCategoryLineIcons {
    categories {
      id
      line_icon_url
    }
    branding {
      home_all_vibe_line_icon_url
    }
  }
`);
