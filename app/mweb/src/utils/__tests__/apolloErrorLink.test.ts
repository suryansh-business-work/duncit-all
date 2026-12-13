import { describe, expect, it, vi } from 'vitest';

type ErrHandler = (arg: { error?: { name: string; message: string } | null }) => void;

const cap = vi.hoisted(() => ({ onError: null as ErrHandler | null }));

vi.mock('@apollo/client/link/error', () => ({
  onError: vi.fn((cb: ErrHandler) => {
    cap.onError = cb;
    return { __err: true };
  }),
}));

import { fallbackT } from '../../i18n/fallback';
import '../apolloErrorLink';

const handle = (error: { name: string; message: string } | null) => cap.onError?.({ error });

describe('apolloErrorLink', () => {
  it('words an aborted request as a slow one, even though DOMException will not let its message be assigned', () => {
    // The production crash on /venue-chat: a timed-out fetch rejects with this, and
    // assigning its message threw "Cannot set property message … which has only a getter".
    const aborted = new DOMException('signal is aborted without reason', 'AbortError');
    expect(() => handle(aborted)).not.toThrow();
    expect(aborted.message).toBe(fallbackT('mweb.common.requestTimedOut'));
    expect(aborted.name).toBe('AbortError');
  });

  it('words a transport failure as no connection', () => {
    const failed = new TypeError('Failed to fetch');
    handle(failed);
    expect(failed.message).toBe(fallbackT('mweb.common.networkUnavailable'));
  });

  it('leaves a server error with its own message, and ignores a missing error', () => {
    const refused = new Error('Phone number already belongs to another lead.');
    handle(refused);
    expect(refused.message).toBe('Phone number already belongs to another lead.');
    expect(() => handle(null)).not.toThrow();
  });
});
