import { gql } from '@apollo/client';

export const CATEGORIES = gql`
  query Categories($filter: CategoryFilterInput) {
    categories(filter: $filter) {
      id
      name
      slug
      icon
      icon_dark
      description
      media {
        url
        type
      }
      level
      parent_id
      is_active
      is_system
      sort_order
      allow_co_hosts
      max_co_hosts
      min_pax
      icon_layout_mweb {
        position
        width
        height
      }
      icon_layout_native {
        position
        width
        height
      }
      gift_card_image_front
      gift_card_image_back
      updated_at
    }
  }
`;
export const CREATE_CATEGORY = gql`
  mutation CreateCategory($input: CreateCategoryInput!) {
    createCategory(input: $input) {
      id
    }
  }
`;
export const UPDATE_CATEGORY = gql`
  mutation UpdateCategory($category_id: ID!, $input: UpdateCategoryInput!) {
    updateCategory(category_id: $category_id, input: $input) {
      id
    }
  }
`;
export const DELETE_CATEGORY = gql`
  mutation DeleteCategory($category_id: ID!) {
    deleteCategory(category_id: $category_id)
  }
`;

export type Level = 'SUPER' | 'CATEGORY' | 'SUB';

/** Where the category icon sits relative to its label in the home vibe tabber. */
export type CategoryIconPosition = 'TOP' | 'BOTTOM' | 'LEFT' | 'RIGHT';

/** Per-surface icon placement + pixel size. CATEGORY-level categories only. */
export interface CategoryIconLayout {
  position: CategoryIconPosition;
  width: number;
  height: number;
}

export interface CatItem {
  id: string;
  name: string;
  icon?: string;
  /** The icon drawn in dark mode and on a selected tile; blank = the apps draw `icon` everywhere. */
  icon_dark: string;
  description?: string;
  media: { url: string; type: 'IMAGE' | 'VIDEO' }[];
  level: Level;
  parent_id: string | null;
  is_active: boolean;
  is_system: boolean;
  sort_order: number;
  allow_co_hosts: boolean;
  max_co_hosts: number;
  min_pax: number;
  icon_layout_mweb?: CategoryIconLayout | null;
  icon_layout_native?: CategoryIconLayout | null;
  gift_card_image_front: string;
  gift_card_image_back: string;
}

export interface FormState {
  id?: string;
  name: string;
  icon: string;
  iconMode: 'ICON' | 'IMAGE';
  /** The dark-mode icon (an image URL) or blank. */
  icon_dark: string;
  description: string;
  mediaText: string;
  sort_order: number;
  is_active: boolean;
  /** SUB-category only. */
  allow_co_hosts: boolean;
  /** SUB-category only, 1-5. */
  max_co_hosts: number;
  /** SUB-category only, 0-50. The fewest people the activity needs; 0 = unset.
   * A host sizing a pod in this sub-category cannot go below it. */
  min_pax: number;
  /** CATEGORY-level only; null until configured. */
  icon_layout_mweb: CategoryIconLayout | null;
  /** CATEGORY-level only; null until configured. */
  icon_layout_native: CategoryIconLayout | null;
  /** The two faces of this category's gift card. Empty = no artwork, and the
   * apps render their generated gradient card instead. Every level may set it. */
  gift_card_image_front: string;
  gift_card_image_back: string;
}

export const blankForm: FormState = {
  name: '',
  icon: '',
  iconMode: 'ICON',
  icon_dark: '',
  description: '',
  mediaText: '',
  sort_order: 0,
  is_active: true,
  allow_co_hosts: false,
  max_co_hosts: 1,
  min_pax: 0,
  icon_layout_mweb: null,
  icon_layout_native: null,
  gift_card_image_front: '',
  gift_card_image_back: '',
};

/** Only what the icon contrast check needs: the colour themes offered and the tile colours set on the server. */
export const ICON_CONTRAST_BRANDING = gql`
  query IconContrastBranding {
    branding {
      theme_token_source
      theme_tokens_light {
        surface
        primary
      }
      theme_tokens_dark {
        surface
        primary
      }
      enabled_color_themes
    }
  }
`;
