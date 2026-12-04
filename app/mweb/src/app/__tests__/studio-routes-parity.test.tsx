/**
 * Every option the shared Studio catalogue gives an mWeb path must open a real
 * page here — the mWeb leg of the menu parity check (the Partner app and native
 * run the same check against their own route tables). A path with no route
 * would land on Not Found in front of a partner; this fails first.
 */
import { isValidElement } from 'react';
import { createRoutesFromElements, matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { STUDIO_OPTIONS_ENTRY, STUDIO_OPTION_LIST, STUDIO_SHARED_SECTIONS } from '@duncit/utils';
import AppRoutes from '../AppRoutes/AppRoutes';

const routesElement = AppRoutes({ superCategory: '', locationId: '', zoneName: '' });
const routes = createRoutesFromElements(routesElement.props.children);

/** The route pattern a path lands on (query dropped), or null. */
const patternFor = (path: string): string | null => {
  const [pathname] = path.split('?');
  return matchRoutes(routes, pathname)?.at(-1)?.route.path ?? null;
};

describe('Studio routes on mWeb', () => {
  it('reads the real route table', () => {
    expect(isValidElement(routesElement)).toBe(true);
    expect(patternFor('/no-such-page')).toBe('*');
  });

  it('opens every studio’s All options page', () => {
    for (const entry of Object.values(STUDIO_OPTIONS_ENTRY)) expect(patternFor(entry.path)).toBe(entry.path);
  });

  it('opens a real page for every option with an mWeb path, in every studio', () => {
    const paths = Object.values(STUDIO_OPTION_LIST)
      .flat()
      .flatMap((option) => (option.path ? [option.path] : []));
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(patternFor(path), path).not.toBe('*');
  });

  it('opens Help, Gig Jobs and Earn, which end every studio', () => {
    const items = STUDIO_SHARED_SECTIONS.flatMap((section) => section.items);
    expect(items.every((item) => typeof item.path === 'string')).toBe(true);
    for (const item of items) {
      if (item.path) expect(patternFor(item.path), item.key).not.toBe('*');
    }
  });

  it('still opens the old paths links already carry', () => {
    for (const path of ['/host/manage', '/venues/manage', '/change-requests', '/venues/availability']) {
      expect(patternFor(path), path).toBe(path);
    }
  });
});
