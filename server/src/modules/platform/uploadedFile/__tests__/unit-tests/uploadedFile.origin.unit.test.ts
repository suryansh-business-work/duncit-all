import type { GraphQLContext } from '@context';
import {
  MCP_ORIGIN,
  MOBILE_ORIGIN,
  isMcpContext,
  normalizeRecordSurface,
  originFromHeaders,
  uploadMetaFromContext,
} from '../../uploadedFile.origin';

type Ctx = Pick<GraphQLContext, 'client' | 'req' | 'user'>;
const ctx = (headers: Record<string, string | string[]> = {}, over: Partial<Ctx> = {}): Ctx =>
  ({ req: { headers }, user: { id: 'u1', roles: [] }, ...over }) as unknown as Ctx;

describe('originFromHeaders', () => {
  it('names the host from the Origin, else the Referer', () => {
    expect(originFromHeaders({ origin: 'https://admin.duncit.com' })).toBe('admin.duncit.com');
    expect(originFromHeaders({ referer: 'https://Uploads.duncit.com/files?x=1' })).toBe('uploads.duncit.com');
    expect(originFromHeaders({ origin: 'null', referer: 'https://pods.duncit.com/' })).toBe('pods.duncit.com');
  });

  it('reads a native upload with no host as the MOBILE app', () => {
    expect(originFromHeaders({}, 'MOBILE')).toBe(MOBILE_ORIGIN);
    expect(originFromHeaders({ 'x-duncit-surface': 'native' })).toBe(MOBILE_ORIGIN);
    expect(originFromHeaders({ 'x-duncit-surface': ['NATIVE'] })).toBe(MOBILE_ORIGIN);
  });

  it('is empty when nothing says where the request came from', () => {
    expect(originFromHeaders(undefined)).toBe('');
    expect(originFromHeaders({ 'x-duncit-surface': 'MWEB' }, 'MWEB')).toBe('');
  });
});

describe('normalizeRecordSurface', () => {
  it('keeps the five recorded surfaces, upper-cased, and nothing else', () => {
    expect(normalizeRecordSurface(' portals ')).toBe('PORTALS');
    expect(['MOBILE', 'MWEB', 'MCP', 'SYSTEM'].map(normalizeRecordSurface)).toEqual(['MOBILE', 'MWEB', 'MCP', 'SYSTEM']);
    expect(normalizeRecordSurface('desktop')).toBe('');
    expect(normalizeRecordSurface(null)).toBe('');
  });
});

describe('uploadMetaFromContext', () => {
  it('attributes an MCP tool call to MCP, whatever request it rides on', () => {
    const mcp = ctx({ origin: 'https://admin.duncit.com' }, { client: { surface: 'API', app: 'mcp-tools' } });
    expect(isMcpContext(mcp)).toBe(true);
    expect(uploadMetaFromContext(mcp, 'PORTALS', 'IMPORT')).toEqual({ userId: 'u1', surface: 'MCP', origin: MCP_ORIGIN, source: 'MCP' });
  });

  it('attributes a console upload to its surface and host', () => {
    expect(uploadMetaFromContext(ctx({ origin: 'https://admin.duncit.com' }), 'portals')).toEqual({
      userId: 'u1',
      surface: 'PORTALS',
      origin: 'admin.duncit.com',
      source: 'UPLOAD',
    });
  });

  it('falls back to the surface the client declared, and the source it was asked for', () => {
    expect(uploadMetaFromContext(ctx({ 'x-duncit-surface': 'NATIVE' }), undefined, 'IMPORT')).toEqual({
      userId: 'u1',
      surface: 'MOBILE',
      origin: MOBILE_ORIGIN,
      source: 'IMPORT',
    });
    expect(uploadMetaFromContext(ctx({ 'x-duncit-surface': 'MWEB', referer: 'https://mweb.duncit.com/p' })).surface).toBe('MWEB');
    expect(uploadMetaFromContext(ctx({ 'x-duncit-surface': 'ADMIN_PORTAL' })).surface).toBe('PORTALS');
    expect(uploadMetaFromContext(ctx({ 'x-duncit-surface': 'PORTAL' })).surface).toBe('PORTALS');
  });

  it('copes with a context that has no request headers or user', () => {
    const bare = { req: {} } as unknown as Ctx;
    expect(isMcpContext(bare)).toBe(false);
    expect(uploadMetaFromContext(bare)).toEqual({ userId: null, surface: '', origin: '', source: 'UPLOAD' });
  });
});
