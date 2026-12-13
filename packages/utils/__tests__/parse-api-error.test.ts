import { describe, expect, it } from 'vitest';
import {
  GENERIC_ERROR_MESSAGE,
  OFFLINE_MESSAGE,
  firstGraphQLError,
  isNetworkFailureMessage,
  isUnknownFieldError,
  parseApiError,
  replaceErrorMessage,
} from '../src/parse-api-error';

describe('parseApiError', () => {
  it('returns the fallback for nullish input', () => {
    expect(parseApiError(null)).toBe(GENERIC_ERROR_MESSAGE);
    expect(parseApiError(undefined)).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('honors a custom fallback for nullish and empty errors', () => {
    expect(parseApiError(null, 'Custom')).toBe('Custom');
    expect(parseApiError({}, 'Custom')).toBe('Custom');
  });

  it('maps a connectivity networkError to a friendly message', () => {
    expect(parseApiError({ networkError: { message: 'Failed to fetch' } })).toBe(OFFLINE_MESSAGE);
  });

  it('maps a generic networkError to a network message', () => {
    expect(parseApiError({ networkError: { message: 'boom' } })).toMatch(/network error/i);
    // networkError present but message undefined → still "Network error"
    expect(parseApiError({ networkError: {} })).toMatch(/network error/i);
  });

  it('returns the first GraphQL error message', () => {
    expect(parseApiError({ graphQLErrors: [{ message: 'Bad input' }, { message: 'second' }] })).toBe(
      'Bad input',
    );
  });

  it('falls through empty graphQLErrors to the plain message', () => {
    expect(parseApiError({ graphQLErrors: [], message: 'Nope' })).toBe('Nope');
  });

  it('detects connectivity wording inside a plain message', () => {
    expect(parseApiError({ message: 'Load failed' })).toBe(OFFLINE_MESSAGE);
    expect(parseApiError({ message: 'Network request failed' })).toBe(OFFLINE_MESSAGE);
  });

  it('passes a plain message through', () => {
    expect(parseApiError({ message: 'Nope' })).toBe('Nope');
  });

  it('falls back when the error object is empty', () => {
    expect(parseApiError({})).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('reads the message off a real Error instance', () => {
    expect(parseApiError(new Error('Boom'))).toBe('Boom');
    expect(parseApiError(new TypeError('Failed to fetch'))).toBe(OFFLINE_MESSAGE);
  });

  it('ranks networkError above graphQLErrors and message', () => {
    expect(
      parseApiError({
        networkError: { message: 'Failed to fetch' },
        graphQLErrors: [{ message: 'Bad input' }],
        message: 'plain',
      }),
    ).toBe(OFFLINE_MESSAGE);
  });

  it('ranks graphQLErrors above the plain message', () => {
    expect(parseApiError({ graphQLErrors: [{ message: 'Bad input' }], message: 'plain' })).toBe(
      'Bad input',
    );
  });

  it('ignores a null networkError and falls through', () => {
    expect(parseApiError({ networkError: null, message: 'Nope' })).toBe('Nope');
    expect(parseApiError({ networkError: null })).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('falls back for an empty-string message rather than rendering nothing', () => {
    expect(parseApiError({ message: '' })).toBe(GENERIC_ERROR_MESSAGE);
    expect(parseApiError({ message: '' }, 'Custom')).toBe('Custom');
  });

  it('falls back for falsy non-object errors', () => {
    expect(parseApiError(0, 'Custom')).toBe('Custom');
    expect(parseApiError('', 'Custom')).toBe('Custom');
    expect(parseApiError(false, 'Custom')).toBe('Custom');
  });

  it('reads the v4 error list, which one thrown CombinedGraphQLErrors carries', () => {
    expect(parseApiError({ errors: [{ message: 'Pod is full' }] })).toBe('Pod is full');
  });

  it('falls back for a bare string error — it carries no .message', () => {
    expect(parseApiError('Boom')).toBe(GENERIC_ERROR_MESSAGE);
  });
});

describe('isNetworkFailureMessage', () => {
  it('matches known fetch-failure wordings case-insensitively', () => {
    expect(isNetworkFailureMessage('Failed to fetch')).toBe(true);
    expect(isNetworkFailureMessage('NETWORK REQUEST FAILED')).toBe(true);
    expect(isNetworkFailureMessage('Load failed')).toBe(true);
  });

  it('does not match unrelated messages', () => {
    expect(isNetworkFailureMessage('Unauthorized')).toBe(false);
  });
});

describe('firstGraphQLError', () => {
  it('reads the v3 shape, where the errors hang off graphQLErrors', () => {
    const err = { graphQLErrors: [{ message: 'Rejected', extensions: { code: 'CONTENT_REJECTED' } }] };

    expect(firstGraphQLError(err)?.extensions?.code).toBe('CONTENT_REJECTED');
  });

  it('reads the v4 shape, where one thrown error carries them on errors', () => {
    const err = { errors: [{ message: 'Rejected', extensions: { code: 'CONTENT_REJECTED' } }] };

    expect(firstGraphQLError(err)?.message).toBe('Rejected');
  });

  it('prefers the v3 list when a client reports both', () => {
    const err = { graphQLErrors: [{ message: 'v3' }], errors: [{ message: 'v4' }] };

    expect(firstGraphQLError(err)?.message).toBe('v3');
  });

  it('answers undefined for anything that carries neither', () => {
    expect(firstGraphQLError(null)).toBeUndefined();
    expect(firstGraphQLError(new Error('plain'))).toBeUndefined();
    expect(firstGraphQLError({ graphQLErrors: [] })).toBeUndefined();
  });
});

describe('isUnknownFieldError', () => {
  const refusal = 'Cannot query field "nearbyPods" on type "Query".';

  it('spots the refusal in the native client message, Apollo v4 errors and Apollo v3 graphQLErrors', () => {
    expect(isUnknownFieldError(new Error(refusal), 'nearbyPods')).toBe(true);
    expect(isUnknownFieldError({ message: 'x', errors: [{ message: refusal }] }, 'nearbyPods')).toBe(true);
    expect(isUnknownFieldError({ graphQLErrors: [{ message: refusal }] }, 'nearbyPods')).toBe(true);
  });

  it('is false for another field, any other failure, or nothing at all', () => {
    expect(isUnknownFieldError(new Error(refusal), 'pods')).toBe(false);
    expect(isUnknownFieldError(new Error('Failed to fetch'), 'nearbyPods')).toBe(false);
    expect(isUnknownFieldError({ errors: [{ message: 'lat must be between -90 and 90' }] }, 'nearbyPods')).toBe(false);
    expect(isUnknownFieldError(null, 'nearbyPods')).toBe(false);
  });
});

describe('replaceErrorMessage', () => {
  it('rewrites the message of an aborted fetch, whose message is a getter with no setter', () => {
    const aborted = new DOMException('signal is aborted without reason', 'AbortError');
    // The production crash: plain assignment throws in strict-mode code.
    expect(() => {
      (aborted as { message: string }).message = 'x';
    }).toThrow(TypeError);
    expect(replaceErrorMessage(aborted, 'The request is taking longer than usual.')).toBe(true);
    expect(aborted.message).toBe('The request is taking longer than usual.');
    expect(aborted.name).toBe('AbortError');
    expect(aborted).toBeInstanceOf(DOMException);
  });

  it('rewrites an ordinary error and keeps the message out of its enumerable keys, like Error does', () => {
    const failed = new TypeError('Failed to fetch');
    expect(replaceErrorMessage(failed, OFFLINE_MESSAGE)).toBe(true);
    expect(failed.message).toBe(OFFLINE_MESSAGE);
    expect(Object.keys(failed)).not.toContain('message');
    expect(String(failed)).toBe(`TypeError: ${OFFLINE_MESSAGE}`);
  });

  it('leaves a frozen error with its real message and says it could not change it', () => {
    const frozen = Object.freeze(new Error('Failed to fetch'));
    expect(replaceErrorMessage(frozen, OFFLINE_MESSAGE)).toBe(false);
    expect(frozen.message).toBe('Failed to fetch');
  });
});
