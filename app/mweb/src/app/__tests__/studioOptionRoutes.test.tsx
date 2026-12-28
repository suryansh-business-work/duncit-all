import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { STUDIO_OPTION_LIST, type PartnerStudioMode } from '@duncit/utils';
import { STUDIO_OPTION_DETAIL_PAGES, STUDIO_OPTION_PAGES, studioOptionRoutes } from '../AppRoutes/studioOptionRoutes';

vi.mock('../AppRoutes/StudioPageGate', () => ({
  withStudioPage: (mode: string, flag: string, page: ReactElement) => ({ mode, flag, page }),
}));

const BrandProbe = () => <p data-testid="brand">{useParams().brandId}</p>;

type RouteEl = ReactElement<{ path: string; element: { mode: string; flag: string; page: ReactElement<{ entity?: string }> } }>;

const routes = studioOptionRoutes() as RouteEl[];
const byPath = new Map(routes.map((route) => [route.props.path, route.props.element]));
const MODES: PartnerStudioMode[] = ['HOST', 'VENUE', 'ECOMM', 'CLUB'];
const flagged = MODES.flatMap((mode) =>
  STUDIO_OPTION_LIST[mode].flatMap(({ path, appFlag }) => (path && appFlag ? [{ mode, path, appFlag }] : [])),
);

describe('studioOptionRoutes', () => {
  it('draws every flagged Studio option in mWeb itself, behind its own studio and flag', () => {
    expect(flagged.length).toBeGreaterThan(0);
    for (const { mode, path, appFlag } of flagged) {
      expect(byPath.get(path), path).toMatchObject({ mode, flag: appFlag });
      expect(byPath.get(path)?.page, path).toBe(STUDIO_OPTION_PAGES[path]);
    }
  });

  it('gives each path one route, and lists no page the catalogue does not', () => {
    const details = Object.values(STUDIO_OPTION_DETAIL_PAGES).flatMap((pages) => Object.keys(pages));
    expect(routes).toHaveLength(byPath.size);
    expect([...byPath.keys()].sort()).toEqual([...flagged.map((option) => option.path), ...details].sort());
  });

  it('opens a brand behind the same gate as the brand list', () => {
    expect(byPath.get('/products/brands/:brandId')).toMatchObject({
      mode: 'ECOMM',
      flag: byPath.get('/products/brands')?.flag,
      page: STUDIO_OPTION_DETAIL_PAGES['/products/brands']['/products/brands/:brandId'],
    });
  });

  it('answers the Partner app’s own brand addresses, so no link leaves the app', () => {
    render(
      <MemoryRouter initialEntries={['/ecomm-brand/b7']}>
        <Routes>
          <Route path="/ecomm-brand/:brandId" element={byPath.get('/ecomm-brand/:brandId')?.page} />
          <Route path="/products/brands/:brandId" element={<BrandProbe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('brand')).toHaveTextContent('b7');
    expect(byPath.get('/ecomm-brand/:brandId/products')).toMatchObject({ mode: 'ECOMM', flag: byPath.get('/products/brands')?.flag });
  });

  it('gives the host and the venue their own banner pages', () => {
    expect(byPath.get('/host/banner-kit')?.page.props.entity).toBe('HOST');
    expect(byPath.get('/venues/banner-kit')?.page.props.entity).toBe('VENUE');
    expect(byPath.get('/host/banners')?.page.props.entity).toBe('HOST');
    expect(byPath.get('/venues/banners')?.page.props.entity).toBe('VENUE');
  });
});
