import { act, renderHook, waitFor } from '@testing-library/react-native';

import { CrmAppWaSafetyDocument } from '@/graphql/waOps';
import { gqlRequest } from '@/services/graphql.client';
import { useGqlQuery } from '../useGqlQuery';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** A screen's query: its states, and answers that come back out of order. */

const request = gqlRequest as jest.Mock;
/** One request on its way, answered when the test says so. */
interface Sent {
  account: string;
  answer: (value: unknown) => Promise<void>;
  fail: (error: unknown) => Promise<void>;
}
let sent: Sent[];
const use = (account_id: string, options: { skip?: boolean; fallbackError?: string } = {}) =>
  useGqlQuery(CrmAppWaSafetyDocument, { account_id }, options);
const mount = (account_id: string, options?: { skip?: boolean; fallbackError?: string }) =>
  renderHook(({ id }: { id: string }) => use(id, options), { initialProps: { id: account_id } });

beforeEach(() => {
  jest.clearAllMocks();
  sent = [];
  request.mockImplementation(
    (_doc: unknown, vars: { account_id: string }) =>
      new Promise((resolve, reject) => {
        sent.push({
          account: vars.account_id,
          answer: (value) => act(async () => resolve(value)),
          fail: (error) => act(async () => reject(error)),
        });
      }),
  );
});

describe('useGqlQuery', () => {
  it('loads, keeps the answer while it is read again, and keeps it when that fails', async () => {
    const { result } = mount('a', { fallbackError: 'Could not load' });
    expect(result.current).toMatchObject({ data: null, loading: true, error: null });
    await sent[0]?.answer({ waSafety: 'first' });
    expect(result.current).toMatchObject({
      data: { waSafety: 'first' },
      loading: false,
      error: null,
    });
    act(() => {
      void result.current.refetch();
    });
    expect(result.current).toMatchObject({ data: { waSafety: 'first' }, loading: true });
    await sent[1]?.fail('not an error object');
    expect(result.current).toMatchObject({
      data: { waSafety: 'first' },
      loading: false,
      error: 'Could not load',
    });
  });

  it('says there was an error even when nothing words it', async () => {
    const { result } = mount('a');
    await sent[0]?.fail('not an error object');
    expect(result.current.error).toBe('error');
  });

  it('asks nothing while it is skipped', () => {
    const { result } = mount('a', { skip: true });
    expect(result.current).toMatchObject({ data: null, loading: false, error: null });
    expect(request).not.toHaveBeenCalled();
  });

  it('never goes back to the answer for other variables that came late', async () => {
    const { result, rerender } = mount('a');
    rerender({ id: 'b' });
    expect(sent.map((item) => item.account)).toEqual(['a', 'b']);
    await sent[1]?.answer({ waSafety: 'b' });
    expect(result.current).toMatchObject({ data: { waSafety: 'b' }, loading: false });
    await sent[0]?.answer({ waSafety: 'a' });
    expect(result.current.data).toEqual({ waSafety: 'b' });
  });

  it('ignores a failure that came after a newer answer', async () => {
    const { result } = mount('a');
    act(() => {
      void result.current.refetch();
    });
    await sent[1]?.answer({ waSafety: 'new' });
    await sent[0]?.fail(new Error('timed out'));
    expect(result.current).toMatchObject({
      data: { waSafety: 'new' },
      loading: false,
      error: null,
    });
  });

  it('shows an earlier answer that came in order, and stays loading for the newer one', async () => {
    const { result } = mount('a');
    act(() => {
      void result.current.refetch();
    });
    await sent[0]?.answer({ waSafety: 'old' });
    expect(result.current).toMatchObject({ data: { waSafety: 'old' }, loading: true });
    await sent[1]?.answer({ waSafety: 'new' });
    expect(result.current).toMatchObject({ data: { waSafety: 'new' }, loading: false });
  });

  it('sets nothing once the screen has gone', async () => {
    const { result, unmount } = mount('a');
    unmount();
    await sent[0]?.answer({ waSafety: 'late' });
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(result.current.loading).toBe(true);
  });
});
