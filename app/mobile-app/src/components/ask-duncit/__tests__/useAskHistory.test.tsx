import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { SEARCH_DEBOUNCE_MS } from '@duncit/utils';

import { useAskHistory } from '@/components/ask-duncit/useAskHistory';
import {
  AskDuncitConversationsDocument,
  AskDuncitMemoryDocument,
  DeleteAskDuncitConversationDocument,
  ForgetAskDuncitFactDocument,
} from '@/graphql/askDuncit';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const chat = (id: string, last_message_at: string | null = '2026-12-01T10:00:00.000Z') => ({
  id,
  title: id,
  role_key: 'USER',
  status: 'OPEN',
  last_message_at,
});
const page = (items: object[], has_more = false) => ({
  askDuncitConversations: { items, has_more },
});
const pause = (ms = 0) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const mount = (initial = { open: true, search: '', memory: false }) =>
  renderHook(
    (p: { open: boolean; search: string; memory: boolean }) =>
      useAskHistory(p.open, p.memory, p.search),
    { initialProps: initial },
  );
const searches = () =>
  mockRequest.mock.calls
    .filter(([document]) => document === AskDuncitConversationsDocument)
    .map(([, variables]) => variables.search);

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockRequest.mockReset().mockResolvedValue(page([chat('a')]));
});
afterEach(() => {
  warn.mockRestore();
  jest.useRealTimers();
});

describe('useAskHistory', () => {
  it('asks nothing while closed', async () => {
    mount({ open: false, search: '', memory: true });
    await pause(SEARCH_DEBOUNCE_MS);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('searches once typing pauses, not on every letter', async () => {
    const { result, rerender } = mount();
    await pause();
    for (const search of ['y', 'yo', 'yoga']) rerender({ open: true, search, memory: false });
    await pause(SEARCH_DEBOUNCE_MS);
    expect(searches()).toEqual([null, 'yoga']);
    expect(result.current).toMatchObject({ loading: false, failed: false, hasMore: false });
    expect(result.current.items.map((item) => item.id)).toEqual(['a']);
  });

  it('keeps the newest search when an older one answers last, or fails last', async () => {
    const waiting: { resolve: (v: unknown) => void; reject: (e: Error) => void }[] = [];
    mockRequest.mockImplementation(
      () => new Promise((resolve, reject) => waiting.push({ resolve, reject })),
    );
    const { result, rerender } = mount();
    await pause();
    rerender({ open: true, search: 'yoga', memory: false });
    await pause(SEARCH_DEBOUNCE_MS);
    rerender({ open: true, search: 'chess', memory: false });
    await pause(SEARCH_DEBOUNCE_MS);
    await act(async () => waiting[2]?.resolve(page([chat('chess')])));
    await act(async () => waiting[1]?.resolve(page([chat('yoga')])));
    await act(async () => waiting[0]?.reject(new Error('late')));
    expect(result.current.items.map((item) => item.id)).toEqual(['chess']);
    expect(result.current).toMatchObject({ loading: false, failed: false });
  });

  it('says so when it cannot load', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    const { result } = mount({ open: true, search: '', memory: true });
    await pause();
    expect(result.current).toMatchObject({ failed: true, loading: false, facts: [] });
    expect(warn).toHaveBeenCalledWith('ask-duncit', 'memory', { error: expect.any(Error) });
  });

  it('adds the next page after the last chat, and only when that one has a date', async () => {
    mockRequest.mockResolvedValueOnce(page([chat('a')], true));
    const { result } = mount();
    await pause();
    mockRequest.mockResolvedValueOnce(page([chat('b', null)]));
    await act(async () => result.current.loadMore());
    expect(mockRequest).toHaveBeenLastCalledWith(
      AskDuncitConversationsDocument,
      { before: '2026-12-01T10:00:00.000Z', search: null },
      { auth: true },
    );
    expect(result.current.items.map((item) => item.id)).toEqual(['a', 'b']);
    await act(async () => result.current.loadMore());
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('deletes a chat and forgets a fact', async () => {
    mockRequest.mockImplementation(async (document: unknown) =>
      document === AskDuncitMemoryDocument
        ? { askDuncitMemory: [{ id: 'f1', text: 'Likes chess' }] }
        : page([chat('a'), chat('b')]),
    );
    const { result } = mount({ open: true, search: '', memory: true });
    await pause();
    expect(result.current.facts).toHaveLength(1);
    await act(async () => result.current.remove('a'));
    await act(async () => result.current.forget('f1'));
    expect(mockRequest).toHaveBeenCalledWith(
      DeleteAskDuncitConversationDocument,
      { id: 'a' },
      { auth: true },
    );
    expect(mockRequest).toHaveBeenCalledWith(
      ForgetAskDuncitFactDocument,
      { id: 'f1' },
      { auth: true },
    );
    expect(result.current.items.map((item) => item.id)).toEqual(['b']);
    expect(result.current.facts).toEqual([]);
  });
});
