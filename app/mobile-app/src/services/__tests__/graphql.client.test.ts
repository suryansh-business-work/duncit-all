import { parse } from 'graphql';
import { ClientError } from 'graphql-request';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { config } from '@/constants/config';
import { getAuthToken } from '@/services/auth-token';
import { graphqlRequest } from '@/services/graphql.client';
import { useAiLimitStore } from '@/stores/ai-limit.store';
import { useConsentStore } from '@/stores/consent.store';
import { ApiError } from '@/utils/errors';

const mockRequest = jest.fn();
const ctorCalls: [string, { headers?: Record<string, string>; signal?: AbortSignal }][] = [];

jest.mock('graphql-request', () => {
  const actual = jest.requireActual('graphql-request');
  return {
    __esModule: true,
    ClientError: actual.ClientError,
    GraphQLClient: jest
      .fn()
      .mockImplementation((url: string, opts: { headers?: Record<string, string> }) => {
        ctorCalls.push([url, opts]);
        return { request: mockRequest };
      }),
  };
});

jest.mock('@/services/auth-token');
const mockedGetToken = jest.mocked(getAuthToken);

const DOC = parse('query Test { __typename }') as never;
const MUTATION_DOC = parse('mutation Do { __typename }') as never;
// A leading fragment definition exercises the non-operation branch of isQuery.
const FRAGMENT_DOC = parse('fragment F on Query { __typename } query WithFrag { ...F }') as never;

beforeEach(() => {
  jest.clearAllMocks();
  ctorCalls.length = 0;
});

afterEach(() => jest.useRealTimers());

describe('graphqlRequest', () => {
  it('returns data on a successful response', async () => {
    mockRequest.mockResolvedValue({ hello: 'world' });
    await expect(graphqlRequest(DOC)).resolves.toEqual({ hello: 'world' });
  });

  it('surfaces the first GraphQL error as an ApiError', async () => {
    mockRequest.mockRejectedValue(
      new ClientError(
        { status: 400, errors: [{ message: 'Email already in use' }] } as never,
        {
          query: 'q',
        } as never,
      ),
    );
    await expect(graphqlRequest(DOC)).rejects.toThrow('Email already in use');
  });

  it('wraps a network failure in a friendly ApiError', async () => {
    mockRequest.mockRejectedValue(new Error('boom'));
    await expect(graphqlRequest(DOC)).rejects.toThrow(/network error/i);
  });

  it('maps an aborted request to a timeout message', async () => {
    mockRequest.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    await expect(graphqlRequest(DOC)).rejects.toThrow(/timed out/i);
  });

  it('does not depend on the DOMException global (Hermes/RN has none)', async () => {
    const original = (global as { DOMException?: unknown }).DOMException;
    delete (global as { DOMException?: unknown }).DOMException;
    try {
      mockRequest.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      await expect(graphqlRequest(DOC)).rejects.toThrow(/timed out/i);
      mockRequest.mockRejectedValue(new Error('Network request failed'));
      await expect(graphqlRequest(DOC)).rejects.toBeInstanceOf(ApiError);
    } finally {
      (global as { DOMException?: unknown }).DOMException = original;
    }
  });

  it('falls back to a generic message when a ClientError carries no errors', async () => {
    // A 5xx is transient, so a query retries up to the cap before surfacing it.
    mockRequest.mockRejectedValue(
      new ClientError({ status: 500, errors: undefined } as never, { query: 'q' } as never),
    );
    await expect(graphqlRequest(DOC)).rejects.toThrow('Request failed.');
    expect(mockRequest).toHaveBeenCalledTimes(3);
  });

  it('retries a transient query failure and resolves on a later attempt', async () => {
    mockRequest
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ ok: true });
    await expect(graphqlRequest(DOC)).resolves.toEqual({ ok: true });
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('detects the query operation even when a fragment is defined first', async () => {
    mockRequest
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ ok: true });
    await expect(graphqlRequest(FRAGMENT_DOC)).resolves.toEqual({ ok: true });
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('never retries a mutation, even on a transient failure', async () => {
    mockRequest.mockRejectedValue(new Error('Network request failed'));
    await expect(graphqlRequest(MUTATION_DOC)).rejects.toThrow(/network error/i);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('retries an opted-in mutation once after a connection failure', async () => {
    mockRequest
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ login: 'ok' });
    await expect(
      graphqlRequest(MUTATION_DOC, undefined, { retryOnNetworkError: true }),
    ).resolves.toEqual({
      login: 'ok',
    });
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('gives an opted-in mutation only one retry', async () => {
    mockRequest.mockRejectedValue(new Error('Network request failed'));
    await expect(
      graphqlRequest(MUTATION_DOC, undefined, { retryOnNetworkError: true }),
    ).rejects.toThrow(/network error/i);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('never retries an opted-in mutation the server answered, or one that timed out', async () => {
    mockRequest.mockRejectedValueOnce(
      new ClientError({ status: 502, errors: [] } as never, { query: 'q' } as never),
    );
    await expect(
      graphqlRequest(MUTATION_DOC, undefined, { retryOnNetworkError: true }),
    ).rejects.toThrow('Request failed.');
    expect(mockRequest).toHaveBeenCalledTimes(1);

    const aborted = new Error('aborted');
    aborted.name = 'AbortError';
    mockRequest.mockRejectedValueOnce(aborted);
    await expect(
      graphqlRequest(MUTATION_DOC, undefined, { retryOnNetworkError: true }),
    ).rejects.toThrow(/timed out/i);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 4xx GraphQL error and surfaces it at once', async () => {
    mockRequest.mockRejectedValue(
      new ClientError(
        { status: 400, errors: [{ message: 'Bad input' }] } as never,
        { query: 'q' } as never,
      ),
    );
    await expect(graphqlRequest(DOC)).rejects.toThrow('Bad input');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('raises the AI limit dialog when a usage limit stopped the call, and only then', async () => {
    useAiLimitStore.setState({ notice: null });
    mockRequest.mockRejectedValueOnce(
      new ClientError(
        {
          status: 200,
          errors: [{ message: 'Bad input', extensions: { code: 'BAD_USER_INPUT' } }],
        } as never,
        { query: 'q' } as never,
      ),
    );
    await expect(graphqlRequest(DOC)).rejects.toThrow('Bad input');
    expect(useAiLimitStore.getState().notice).toBeNull();
    mockRequest.mockRejectedValueOnce(
      new ClientError(
        {
          status: 200,
          errors: [
            {
              message: 'Used up',
              extensions: {
                code: 'AI_UPSTREAM_ERROR',
                ai_limit: { scope: 'CHANNEL', reason: 'USD', limit_usd: 5 },
              },
            },
          ],
        } as never,
        { query: 'q' } as never,
      ),
    );
    await expect(graphqlRequest(DOC)).rejects.toThrow('Used up');
    expect(useAiLimitStore.getState().notice).toMatchObject({ scope: 'CHANNEL', limit_usd: 5 });
    useAiLimitStore.setState({ notice: null });
  });

  it('treats a non-Error rejection as a transient transport failure', async () => {
    mockRequest.mockRejectedValue('weird failure');
    await expect(graphqlRequest(DOC)).rejects.toThrow(/network error/i);
    expect(mockRequest).toHaveBeenCalledTimes(3);
  });

  it('fires the timeout guard and maps the abort to a timeout error', async () => {
    jest.useFakeTimers();
    let rejectRequest: (error: unknown) => void = () => undefined;
    mockRequest.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectRequest = reject;
        }),
    );

    const promise = graphqlRequest(DOC);
    // The request is sent only after the headers resolve (device id is awaited),
    // so advance asynchronously: microtasks settle, then the timeout fires.
    await jest.advanceTimersByTimeAsync(config.requestTimeoutMs);
    const signal = ctorCalls[0]?.[1].signal;
    expect(signal?.aborted).toBe(true); // the guard called controller.abort()
    rejectRequest(Object.assign(new Error('aborted'), { name: 'AbortError' }));

    await expect(promise).rejects.toThrow(/timed out/i);
  });

  it('attaches the bearer token when auth is requested', async () => {
    mockedGetToken.mockResolvedValue('jwt-123');
    mockRequest.mockResolvedValue({});
    await graphqlRequest(DOC, undefined, { auth: true });
    expect(ctorCalls[0]?.[1].headers?.Authorization).toBe('Bearer jwt-123');
  });

  it('declares the tracking choice on every request', async () => {
    mockRequest.mockResolvedValue({});
    await graphqlRequest(DOC);
    expect(ctorCalls[0]?.[1].headers?.['x-consent']).toBe('none');

    useConsentStore.setState({
      choice: { analytics: true, marketing: false, decided_at: '2026-10-01T00:00:00.000Z' },
    });
    await graphqlRequest(DOC);
    expect(ctorCalls[1]?.[1].headers?.['x-consent']).toBe('analytics');
    useConsentStore.setState({ choice: null });
  });

  it.each([
    ['android', 'ANDROID'],
    ['ios', 'IOS'],
  ] as const)(
    'names the %s store build so Admin > Users can tell the platforms apart',
    async (os, header) => {
      const originalOS = Platform.OS;
      Platform.OS = os;
      try {
        mockRequest.mockResolvedValue({});
        await graphqlRequest(DOC);
        expect(ctorCalls[0]?.[1].headers?.['x-duncit-platform']).toBe(header);
        expect(ctorCalls[0]?.[1].headers?.['x-duncit-surface']).toBe('NATIVE');
      } finally {
        Platform.OS = originalOS;
      }
    },
  );

  it.each([
    ['android', 'com.duncit.mobile'],
    ['ios', 'com.duncit.venuestudio'],
  ] as const)(
    'names the %s build by its store identifier and version for Tech > Installed versions',
    async (os, appId) => {
      const originalOS = Platform.OS;
      Platform.OS = os;
      // expoConfig is a read-only getter, so the build is described through a fresh module registry.
      let clientHeaders: typeof import('@/services/graphql.client').clientHeaders = jest.fn();
      jest.isolateModules(() => {
        jest.doMock('expo-constants', () => ({
          __esModule: true,
          default: {
            expoConfig: {
              ...Constants.expoConfig,
              version: '1.87.1600',
              android: { package: 'com.duncit.mobile' },
              ios: { bundleIdentifier: 'com.duncit.venuestudio' },
            },
          },
        }));
        ({ clientHeaders } = jest.requireActual<typeof import('@/services/graphql.client')>(
          '@/services/graphql.client',
        ));
      });
      try {
        const headers = await clientHeaders();
        expect(headers['x-duncit-app-id']).toBe(appId);
        expect(headers['x-duncit-app-version']).toBe('1.87.1600');
      } finally {
        Platform.OS = originalOS;
      }
    },
  );

  it('leaves the platform header off the web build, which a browser would preflight', async () => {
    const originalOS = Platform.OS;
    Platform.OS = 'web';
    try {
      mockRequest.mockResolvedValue({});
      await graphqlRequest(DOC);
      expect(ctorCalls[0]?.[1].headers).not.toHaveProperty('x-duncit-platform');
      expect(ctorCalls[0]?.[1].headers).not.toHaveProperty('x-duncit-app-id');
      expect(ctorCalls[0]?.[1].headers).not.toHaveProperty('x-duncit-app-version');
    } finally {
      Platform.OS = originalOS;
    }
  });

  it('omits the auth header when no token is stored', async () => {
    mockedGetToken.mockResolvedValue(null);
    mockRequest.mockResolvedValue({});
    await graphqlRequest(DOC, undefined, { auth: true });
    expect(ctorCalls[0]?.[1].headers?.Authorization).toBeUndefined();
  });
});
