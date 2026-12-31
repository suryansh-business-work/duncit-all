import { describe, expect, it } from 'vitest';
import { STUDIO_OPTIONS_ENTRY, type PartnerStudioMode } from '@duncit/utils';
import { studioOfPath, studioOptionPath, studioRoutePath, studioTabPath, studioView } from '../studioPaths';

describe('studio paths', () => {
  it.each([
    ['HomeTab', '/venues/options'],
    ['StudioTab', '/venues/options?view=studio'],
    ['AccountTab', '/venues/options?view=account'],
    ['MoreTab', '/venues/options?view=more'],
    ['OrdersTab', '/venues/smart/kitchen'],
    ['PosTab', '/venues/smart/pos'],
    ['TablesTab', '/venues/smart/tables'],
  ] as const)('leads the %s to %s', (tab, path) => {
    expect(studioTabPath('VENUE', tab)).toBe(path);
  });

  it.each([
    ['', 'dashboard'],
    ['view=studio', 'studio'],
    ['view=account', 'account'],
    ['view=more', 'more'],
    ['view=nonsense', 'dashboard'],
    ['search=1', 'studio'],
    ['search=1&view=account', 'studio'],
  ])('reads "%s" as the %s', (query, view) => {
    expect(studioView(new URLSearchParams(query))).toBe(view);
  });

  it('finds an option’s page by key or native route, and the studio’s home for one it does not list', () => {
    expect(studioOptionPath('HOST', 'publish')).toBe('/host/publish');
    expect(studioOptionPath('HOST', 'not-an-option')).toBe('/host/options');
    expect(studioRoutePath('VENUE', 'VenueSmartInsights')).toBe('/venues/smart/insights');
    expect(studioRoutePath('VENUE', 'NotARoute')).toBe('/venues/options');
  });

  it('knows every registered studio by its home, with or without a closing slash', () => {
    for (const mode of Object.keys(STUDIO_OPTIONS_ENTRY) as PartnerStudioMode[]) {
      expect(studioOfPath(STUDIO_OPTIONS_ENTRY[mode].path)).toBe(mode);
      expect(studioOfPath(`${STUDIO_OPTIONS_ENTRY[mode].path}/`)).toBe(mode);
    }
  });

  it('gives Venue Smart’s tab pages to Venue Studio, and other pages to none', () => {
    expect(studioOfPath('/venues/smart/pos')).toBe('VENUE');
    expect(studioOfPath('/venues/smart/kitchen')).toBe('VENUE');
    expect(studioOfPath('/venues/smart/tables')).toBe('VENUE');
    expect(studioOfPath('/venues/smart/cameras')).toBeNull();
    expect(studioOfPath('/')).toBeNull();
    expect(studioOfPath('/venues')).toBeNull();
  });
});
