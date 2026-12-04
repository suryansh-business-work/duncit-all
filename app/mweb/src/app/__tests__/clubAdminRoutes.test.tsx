/**
 * The Club Admin pages the Partners console has must open a real page on mWeb
 * too (rule 27): the club's WhatsApp, its hosts and one host. A missing route
 * would land a club admin on Not Found from the very buttons that link there.
 */
import { createRoutesFromElements, matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';
import AppRoutes from '../AppRoutes/AppRoutes';

const routesElement = AppRoutes({ superCategory: '', locationId: '', zoneName: '' });
const routes = createRoutesFromElements(routesElement.props.children);

const match = (path: string) => matchRoutes(routes, path)?.at(-1);

describe('Club Admin routes on mWeb', () => {
  it('opens the club’s WhatsApp page', () => {
    const hit = match('/clubs/c1/whatsapp');
    expect(hit?.route.path).toBe('/clubs/:clubId/whatsapp');
    expect(hit?.params).toEqual({ clubId: 'c1' });
  });

  it('opens the club’s hosts and one host’s page', () => {
    expect(match('/clubs/c1/hosts')?.route.path).toBe('/clubs/:clubId/hosts');
    const host = match('/clubs/c1/hosts/u9');
    expect(host?.route.path).toBe('/clubs/:clubId/hosts/:userId');
    expect(host?.params).toEqual({ clubId: 'c1', userId: 'u9' });
  });

  it('does not shadow a real club page or the pods routes beside them', () => {
    expect(match('/clubs/c1/pods')?.route.path).toBe('/clubs/:clubId/pods');
    expect(match('/clubs/c1/hosts/u9/extra')?.route.path).toBe('*');
  });
});
