import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { searchHandler } from './search-route';

const req = {} as IncomingMessage;
const res = {} as ServerResponse;

function setup(shell: string | null = '<html>search</html>') {
  const server = { redirect: vi.fn(), readPage: vi.fn(() => shell), sendHtml: vi.fn(), notFound: vi.fn() };
  return { server, handle: searchHandler(server) };
}

describe('searchHandler', () => {
  it('leaves an address that is not a search to the rest of the server', () => {
    const { server, handle } = setup();
    expect(handle(req, res, '/about', '?q=yoga')).toBe(false);
    for (const reply of Object.values(server)) expect(reply).not.toHaveBeenCalled();
  });

  it('serves the built search page at a search’s own address', () => {
    const { server, handle } = setup();
    expect(handle(req, res, '/search/board-games', '')).toBe(true);
    expect(server.readPage).toHaveBeenCalledWith('/search');
    expect(server.sendHtml).toHaveBeenCalledWith(req, res, '<html>search</html>');
    expect(server.redirect).not.toHaveBeenCalled();
  });

  it('moves any other spelling to the search’s own address', () => {
    const { server, handle } = setup();
    expect(handle(req, res, '/search', '?q=Board+Games')).toBe(true);
    expect(server.redirect).toHaveBeenCalledWith(res, 302, '/search/board-games');
    expect(server.readPage).not.toHaveBeenCalled();
  });

  it('answers not found when the build has no search page', () => {
    const { server, handle } = setup(null);
    expect(handle(req, res, '/search', '')).toBe(true);
    expect(server.notFound).toHaveBeenCalledWith(req, res);
    expect(server.sendHtml).not.toHaveBeenCalled();
  });
});
