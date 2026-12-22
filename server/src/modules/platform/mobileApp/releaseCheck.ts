/**
 * One line of a release or pre-flight check. Kept apart from the release policy
 * so the checklist modules, which the policy itself calls, can build checks
 * without importing it back.
 */

export type ReleaseCheckStatus = 'PASS' | 'WARN' | 'BLOCK';

export interface ReleaseCheck {
  key: string;
  status: ReleaseCheckStatus;
  /** Why, in a sentence. Empty when it passed. */
  detail: string;
  /** What to do about it, exactly. Left out when there is nothing to do. */
  fix?: string;
}

const checkOf = (status: ReleaseCheckStatus, key: string, detail: string, fix: string): ReleaseCheck => ({
  key,
  status,
  detail,
  ...(fix ? { fix } : {}),
});

export const pass = (key: string, detail = ''): ReleaseCheck => checkOf('PASS', key, detail, '');
export const warn = (key: string, detail: string, fix = ''): ReleaseCheck => checkOf('WARN', key, detail, fix);
export const block = (key: string, detail: string, fix = ''): ReleaseCheck => checkOf('BLOCK', key, detail, fix);
