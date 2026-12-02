/**
 * The last Express handler: any REST route that throws (or calls next(err))
 * lands here instead of Express's default HTML stack page.
 *
 * It logs the method, the path (never the query string, and with token-like
 * segments masked — several routes carry a signed link in the path) and the
 * status, then answers a generic JSON body. Nothing from the error itself goes
 * back to the caller.
 *
 * A thrown error that already names a client status (body-parser's 400 for bad
 * JSON, 413 for an oversized body) keeps it; everything else is a 500.
 */
import type { ErrorRequestHandler } from 'express';
import { logs } from './log';

/** A segment that looks like an id or a signed token rather than a route word. */
const OPAQUE_SEGMENT = /^(?=.*\d)[\w.~-]{16,}$|^[\w.~-]{40,}$/;

export function maskPath(path: string): string {
  return path
    .split('/')
    .map((segment) => (OPAQUE_SEGMENT.test(segment) ? ':id' : segment))
    .join('/');
}

function statusOf(error: unknown): number {
  if (!(error instanceof Object)) return 500;
  let status: unknown;
  if ('status' in error) status = error.status;
  else if ('statusCode' in error) status = error.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : 500;
}

export const restErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = statusOf(error);
  const detail = {
    error,
    method: req.method,
    path: maskPath(req.originalUrl.split(/[?#]/)[0]),
    status,
  };
  if (status >= 500) logs.server.error('rest', 'expressError', detail);
  else logs.server.warn('rest', 'expressError', detail);
  res.status(status).json({
    error: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST',
    message: status >= 500 ? 'Something went wrong. Please try again.' : 'The request could not be processed.',
  });
};
