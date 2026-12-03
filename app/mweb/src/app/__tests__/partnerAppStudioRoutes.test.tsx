import type { JSX } from 'react';
import { isValidElement, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { PARTNER_APP_STUDIO_PATHS, partnerAppStudioRoutes } from '../AppRoutes/partnerAppStudioRoutes';

vi.mock('../AppRoutes/StudioPageGate', () => ({
  withStudioPage: (mode: string, flag: string, el: JSX.Element) => ({ mode, flag, el }),
}));

type RouteEl = ReactElement<{ path: string; element: { mode: string; flag: string; el: ReactElement<{ path: string }> } }>;

const routes = partnerAppStudioRoutes() as RouteEl[];
const byPath = new Map(routes.map((route) => [route.props.path, route.props.element]));
const catalogue = [...STUDIO_OPTION_LIST.HOST, ...STUDIO_OPTION_LIST.VENUE, ...STUDIO_OPTION_LIST.ECOMM];

describe('partnerAppStudioRoutes', () => {
  it('gives every listed path one route, and no other path', () => {
    expect(routes.every((route) => isValidElement(route))).toBe(true);
    expect([...byPath.keys()].sort()).toEqual(Object.keys(PARTNER_APP_STUDIO_PATHS).sort());
  });

  it('opens each option’s own Partner app page, behind its studio role and Admin flag from the catalogue', () => {
    for (const [path, mode] of Object.entries(PARTNER_APP_STUDIO_PATHS)) {
      const option = catalogue.find((o) => o.path === path);
      const gate = byPath.get(path);
      expect(option?.appFlag, path).toBeTruthy();
      expect(gate?.mode, path).toBe(mode);
      expect(gate?.flag, path).toBe(option?.appFlag);
      expect(gate?.el.props.path, path).toBe(option?.portal);
    }
  });

  it('sends a Brand option to its Partner Brand page, never the e-commerce store', () => {
    expect(byPath.get('/products/brands')?.el.props.path).toBe('/ecomm-brand');
    expect(byPath.get('/products/returns')?.el.props.path).toBe('/ecomm-brand/returns');
  });

  it('leaves out the pages mWeb already draws', () => {
    expect(byPath.has('/venues/calendar')).toBe(false);
    expect(byPath.has('/venues/price-rules')).toBe(false);
  });
});
