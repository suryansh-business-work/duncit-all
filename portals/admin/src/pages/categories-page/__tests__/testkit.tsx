import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MemoryRouter } from 'react-router';
import { BRANDING } from '../../branding-page/queries';
import { CATEGORIES, ICON_CONTRAST_BRANDING, type Level } from '../queries';

const theme = createTheme();

/**
 * The icon contrast panel (on the "All" card and in the dialog) asks Branding for
 * the colour themes and tile colours. Every screen here gets this answer, so a
 * test that is not about contrast needs no mock of its own: local tokens, every
 * theme offered.
 */
export const iconContrastBrandingMock: MockedResponse = {
  request: { query: ICON_CONTRAST_BRANDING },
  result: {
    data: {
      branding: {
        __typename: 'Branding',
        theme_token_source: 'LOCAL',
        theme_tokens_light: null,
        theme_tokens_dark: null,
        enabled_color_themes: [],
      },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

function Providers({
  mocks,
  children,
}: Readonly<{ mocks: readonly MockedResponse[]; children: ReactNode }>) {
  return (
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...mocks, iconContrastBrandingMock]}>
      {/* The category dialog keeps its open tab in the URL (`selectedtab_category`). */}
      <MemoryRouter>
        <ThemeProvider theme={theme}>{children}</ThemeProvider>
      </MemoryRouter>
    </MockedProvider>
  );
}

/**
 * Renders a categories-page component inside the two providers its screens rely
 * on: Apollo's `MockedProvider` and the MUI theme. `MockedProvider` runs with
 * its default `addTypename: true`, so every mocked payload below carries
 * `__typename` — which is what keeps the mock cache behaving like production.
 */
export function renderWithProviders(ui: ReactElement, mocks: readonly MockedResponse[] = []) {
  return render(<Providers mocks={mocks}>{ui}</Providers>);
}

interface CategoryNode {
  __typename: string;
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  icon_dark: string;
  description: string | null;
  media: { __typename: string; url: string; type: 'IMAGE' | 'VIDEO' }[];
  level: Level;
  parent_id: string | null;
  is_active: boolean;
  is_system: boolean;
  sort_order: number;
  allow_co_hosts: boolean | null;
  max_co_hosts: number | null;
  min_pax: number | null;
  icon_layout_mweb: { __typename: string; position: string; width: number; height: number } | null;
  icon_layout_native: { __typename: string; position: string; width: number; height: number } | null;
  gift_card_image_front: string;
  gift_card_image_back: string;
  updated_at: string;
}

/** One `categories` row shaped exactly like the CATEGORIES selection set. */
export const catNode = (over: Partial<CategoryNode> = {}): CategoryNode => ({
  __typename: 'Category',
  id: 'c1',
  name: 'Cricket',
  slug: 'cricket',
  icon: '',
  icon_dark: '',
  description: null,
  media: [],
  level: 'CATEGORY',
  parent_id: null,
  is_active: true,
  is_system: false,
  sort_order: 0,
  allow_co_hosts: false,
  max_co_hosts: 1,
  min_pax: 0,
  icon_layout_mweb: null,
  icon_layout_native: null,
  gift_card_image_front: '',
  gift_card_image_back: '',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...over,
});

export const mediaNode = (url: string, type: 'IMAGE' | 'VIDEO' = 'IMAGE') => ({
  __typename: 'CategoryMedia',
  url,
  type,
});

/** A CATEGORIES mock keyed on the exact `filter` variables ColumnPanel sends. */
export const categoriesMock = (
  level: Level,
  parentId: string | null,
  categories: CategoryNode[]
): MockedResponse => ({
  request: { query: CATEGORIES, variables: { filter: { level, parent_id: parentId } } },
  result: { data: { categories } },
});

export const categoriesErrorMock = (
  level: Level,
  parentId: string | null,
  error: Error
): MockedResponse => ({
  request: { query: CATEGORIES, variables: { filter: { level, parent_id: parentId } } },
  error,
});

interface BrandingOverrides {
  home_all_vibe_icon_url?: string;
  home_all_vibe_icon_dark_url?: string;
  home_all_vibe_icon_layout?: { __typename: string; position: string; width: number; height: number } | null;
  home_show_all_vibe_categories?: boolean;
}

/**
 * The Branding singleton with every field in BRANDING_FIELDS present — Apollo's
 * cache returns `undefined` for a partial payload, so a short mock would make
 * the card render its "no data" path instead of the values under test.
 */
export const brandingNode = (over: BrandingOverrides = {}) => ({
  __typename: 'Branding',
  app_name: 'Duncit',
  logo_url: '',
  primary_color: '#000000',
  support_email: 'support@duncit.com',
  support_phone: '',
  mweb_favicon_url: '',
  mweb_logo_url: '',
  mweb_splash_url: '',
  mweb_splash_type: 'IMAGE',
  mweb_splash_fold_url: '',
  mweb_splash_fold_type: 'IMAGE',
  mobile_favicon_url: '',
  mobile_logo_url: '',
  mobile_splash_url: '',
  mobile_splash_type: 'IMAGE',
  mobile_splash_fold_url: '',
  mobile_splash_fold_type: 'IMAGE',
  portals_favicon_url: '',
  portals_logo_url: '',
  portals_splash_url: '',
  portals_splash_type: 'IMAGE',
  website_header_logo_url: '',
  website_footer_logo_url: '',
  website_favicon_url: '',
  android_app_url: '',
  ios_app_url: '',
  app_min_supported_version: '',
  home_all_vibe_icon_url: '',
  home_all_vibe_icon_dark_url: '',
  home_all_vibe_icon_layout: null,
  home_show_all_vibe_categories: false,
  home_vibe_heading: '',
  home_vibe_subheading: '',
  home_header_tagline: '',
  mobile_font_family: 'Open Sans',
  mweb_font_family: 'Open Sans',
  portals_font_family: 'Open Sans',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...over,
});

export const brandingMock = (over: BrandingOverrides = {}): MockedResponse => ({
  request: { query: BRANDING },
  result: { data: { branding: brandingNode(over) } },
});

export const layoutNode = (position: string, width: number, height: number) => ({
  __typename: 'CategoryIconLayout',
  position,
  width,
  height,
});
