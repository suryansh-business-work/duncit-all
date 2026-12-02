import type { RequestVerdict } from './requestPolicy.ts';

/**
 * What a tab shows when the policy stops its navigation. Aborting the request
 * left Chrome's own `chrome-error://` page, which says nothing about why; this
 * page names the host and the rule, so the person (and an AI reading the
 * snapshot) knows what to do. Only the host is shown: a path or query string
 * could carry a token.
 */

export const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).hostname : 'That address');

const REASONS: Readonly<Record<Exclude<RequestVerdict, 'ALLOW'>, string>> = {
  BLOCKED_NAVIGATION: 'is not one of the hosts this application may open. If it belongs to the application, add it to the application in the Tech portal.',
  BLOCKED_HOST: 'is not one of the hosts this session may reach.',
  BLOCKED_READ_ONLY: 'may only be read in this session, and this request would change something.',
};

// A host may hold & ' and " (new URL keeps them), so it is escaped before it is put in the page.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as const;
const escapeHtml = (value: string): string => value.replaceAll(/[&<>"']/g, (char) => ESCAPES[char as keyof typeof ESCAPES]);

export function blockedPage(verdict: Exclude<RequestVerdict, 'ALLOW'>, url: string): { status: number; contentType: string; body: string } {
  const host = escapeHtml(hostOf(url));
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blocked in the simulator</title></head><body data-simulator-blocked="${verdict}"><main role="alert"><h1>This page was not opened</h1><p><strong>${host}</strong> ${REASONS[verdict]}</p><p>The session is still running: go back to carry on.</p></main></body></html>`;
  return { status: 403, contentType: 'text/html; charset=utf-8', body };
}
