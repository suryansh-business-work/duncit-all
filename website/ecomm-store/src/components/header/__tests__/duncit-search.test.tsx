import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { mainSiteUrl } from '../../../config/env';
import { DuncitSearchLink } from '../DuncitSearch';
import { NavRow } from '../NavRow';
import { MobileMenuDrawer } from '../mobile-menu/MobileMenuDrawer';

// The header's neighbours each need the store's providers and data; what is
// tested here is that the nav row and the phone menu carry the Duncit search.
vi.mock('../../../i18n', () => ({ useStoreT: () => ({ t: (key: string) => key }) }));
vi.mock('../../../app/providers/StoreSettingsProvider', () => ({ useStoreSettings: () => ({ nav_links: [] }) }));
vi.mock('../mega-menu', () => ({ MegaMenu: () => null }));
vi.mock('../search-form', () => ({ SearchForm: () => null }));
vi.mock('../ColorModeButton', () => ({ ColorModeButton: () => null }));
vi.mock('../navigation', () => ({ useNavigationData: () => ({ categories: [], collections: [], pages: [] }) }));
vi.mock('../mobile-menu/ExtrasSection', () => ({ ExtrasSection: () => null }));
vi.mock('../mobile-menu/MenuSections', () => ({ AccountSection: () => null, HelpSection: () => null, ShopLinks: () => null }));
vi.mock('../mobile-menu/OperatorLinks', () => ({ OperatorLinks: () => null }));
vi.mock('../mobile-menu/PetSections', () => ({ PetSections: () => null }));
// A drawer is a portal, which a server render leaves out; its contents are what matter.
vi.mock('@mui/material', async (original) => ({
  ...(await original<typeof import('@mui/material')>()),
  Drawer: ({ children }: { children: import('react').ReactNode }) => children,
}));

const render = (element: import('react').ReactElement) => renderToStaticMarkup(createElement(MemoryRouter, null, element));
const SEARCH_URL = `${mainSiteUrl()}/search`;
const linkTo = (html: string) => /<a[^>]*href="([^"]*\/search)"/.exec(html)?.[1];

describe('the store’s way to the Duncit search', () => {
  it('is a link out of the store, with its words on it', () => {
    for (const placement of ['row', 'menu'] as const) {
      const html = render(createElement(DuncitSearchLink, { placement }));
      expect(linkTo(html)).toBe(SEARCH_URL);
      expect(html).toContain('ecommStore.header.duncitSearch');
    }
  });

  it('is in the desktop nav row', () => {
    expect(linkTo(render(createElement(NavRow)))).toBe(SEARCH_URL);
  });

  it('is in the phone menu', () => {
    const html = render(createElement(MobileMenuDrawer, { id: 'menu', open: true, onClose: vi.fn() }));
    expect(linkTo(html)).toBe(SEARCH_URL);
  });
});
