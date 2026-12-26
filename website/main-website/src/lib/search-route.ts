/**
 * How the HTML server (server/main.ts) answers a search address: the one built
 * search page at /search/<words-with-dashes>, whose script reads the words from
 * the address, and any other spelling of a search (?q=, spaces, capitals) moved
 * there.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

import { SEARCH_PATH, searchAnswer } from './search-path';

/** The server's own ways of answering a request. */
export interface SearchServer {
  redirect: (res: ServerResponse, status: number, location: string) => void;
  /** A built page's HTML, or null when the build has none. */
  readPage: (urlPath: string) => string | null;
  sendHtml: (req: IncomingMessage, res: ServerResponse, html: string) => void;
  notFound: (req: IncomingMessage, res: ServerResponse) => void;
}

/** A handler that answers a search address, and says false for every other one. */
export const searchHandler =
  (server: SearchServer) =>
  (req: IncomingMessage, res: ServerResponse, pathname: string, search: string): boolean => {
    const answer = searchAnswer(pathname, search);
    if (answer === 'NONE') return false;
    if (answer !== 'PAGE') {
      server.redirect(res, 302, answer.redirect);
      return true;
    }
    const shell = server.readPage(SEARCH_PATH);
    if (shell) server.sendHtml(req, res, shell);
    else server.notFound(req, res);
    return true;
  };
