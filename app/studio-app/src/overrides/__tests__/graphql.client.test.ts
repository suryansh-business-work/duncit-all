import { parse } from 'graphql';

import { ApiError } from '@/utils/errors';
import * as client from '@/services/graphql.client';
import { useDeviceSessionStore } from '@studio/venueSmart/device/deviceSession.store';
import { SESSION } from '@studio/venueSmart/device/__fixtures__/device';

const mockMemberRequest = jest.fn();
const mockClientHeaders = jest.fn();
jest.mock('../../../../mobile-app/src/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockMemberRequest(...args),
  clientHeaders: (...args: unknown[]) => mockClientHeaders(...args),
}));
const mockClear = jest.fn(async () => undefined);
jest.mock('@studio/venueSmart/device/deviceSession', () => ({
  loadDeviceSession: jest.fn(async () => null),
  saveDeviceSession: jest.fn(async () => undefined),
  clearDeviceSession: () => mockClear(),
}));

const { declaresDeviceSession, graphqlRequest, withDeviceSession } = client;

/** A Venue Smart operation: it takes the device's session. */
const BOARD = parse(`
  query Board($venue_id: ID!, $deviceSession: String) {
    board(venue_id: $venue_id, deviceSession: $deviceSession) { id }
  }
`);
/** Any other operation. */
const ME = parse('query Me { me { id } }');
/** A document with a fragment only: no operation, so no variable. */
const FRAGMENT = parse('fragment F on User { id }');

const INITIAL = useDeviceSessionStore.getState();
const pair = () => useDeviceSessionStore.setState({ session: SESSION });
const ended = () => new ApiError('ended', 401, { code: 'VENUE_DEVICE_SESSION_ENDED' });

beforeEach(() => {
  useDeviceSessionStore.setState(INITIAL, true);
  mockMemberRequest.mockReset().mockResolvedValue({ ok: true });
  mockClear.mockClear();
});

describe('declaresDeviceSession', () => {
  it('reads the operation variables', () => {
    expect(declaresDeviceSession(BOARD)).toBe(true);
    expect(declaresDeviceSession(ME)).toBe(false);
    expect(declaresDeviceSession(FRAGMENT)).toBe(false);
  });
});

describe('withDeviceSession', () => {
  it('changes nothing in owner mode (no device session)', () => {
    const vars = { venue_id: 'v1' };
    expect(withDeviceSession(BOARD, vars, null)).toBe(vars);
  });

  it('fills in a missing session on a Venue Smart operation', () => {
    expect(withDeviceSession(BOARD, { venue_id: 'v1' }, 'sess-1')).toEqual({
      venue_id: 'v1',
      deviceSession: 'sess-1',
    });
  });

  it('fills in a session the caller passed as undefined', () => {
    expect(
      withDeviceSession(BOARD, { venue_id: 'v1', deviceSession: undefined }, 'sess-1'),
    ).toEqual({
      venue_id: 'v1',
      deviceSession: 'sess-1',
    });
  });

  it('fills it in when the caller sent no variables at all', () => {
    expect(withDeviceSession(BOARD, undefined, 'sess-1')).toEqual({ deviceSession: 'sess-1' });
  });

  it('keeps a session the caller set itself', () => {
    const vars = { venue_id: 'v1', deviceSession: 'other' };
    expect(withDeviceSession(BOARD, vars, 'sess-1')).toBe(vars);
  });

  it('leaves operations without the variable untouched', () => {
    expect(withDeviceSession(ME, undefined, 'sess-1')).toBeUndefined();
  });
});

describe('graphqlRequest', () => {
  it('delegates unchanged to the member client in owner mode', async () => {
    const vars = { venue_id: 'v1' };
    await expect(graphqlRequest(BOARD, vars, { auth: true })).resolves.toEqual({ ok: true });
    expect(mockMemberRequest).toHaveBeenCalledWith(BOARD, vars, { auth: true });
  });

  it('sends the paired device session with the default options', async () => {
    pair();
    await graphqlRequest(BOARD, { venue_id: 'v1', deviceSession: undefined });
    expect(mockMemberRequest).toHaveBeenCalledWith(
      BOARD,
      { venue_id: 'v1', deviceSession: 'sess-1' },
      {},
    );
  });

  it('forgets a session the server ended on a call it rode on, and still throws', async () => {
    pair();
    const error = ended();
    mockMemberRequest.mockRejectedValue(error);
    await expect(graphqlRequest(BOARD, { venue_id: 'v1' })).rejects.toBe(error);
    expect(useDeviceSessionStore.getState()).toMatchObject({ session: null, ended: true });
    expect(mockClear).toHaveBeenCalled();
  });

  it('keeps the session on any other failure', async () => {
    pair();
    mockMemberRequest.mockRejectedValue(new ApiError('Network error.'));
    await expect(graphqlRequest(BOARD, { venue_id: 'v1' })).rejects.toThrow('Network error.');
    expect(useDeviceSessionStore.getState().session).toEqual(SESSION);
  });

  it('keeps the session when the ended answer came for a call it did not ride on', async () => {
    pair();
    mockMemberRequest.mockRejectedValue(ended());
    await expect(
      graphqlRequest(BOARD, { venue_id: 'v1', deviceSession: 'other' }),
    ).rejects.toThrow();
    await expect(graphqlRequest(ME)).rejects.toThrow();
    expect(useDeviceSessionStore.getState().session).toEqual(SESSION);
  });

  it('keeps a session paired again while the call was out', async () => {
    pair();
    mockMemberRequest.mockImplementation(async () => {
      useDeviceSessionStore.setState({ session: { ...SESSION, token: 'sess-2' } });
      throw ended();
    });
    await expect(graphqlRequest(BOARD, { venue_id: 'v1' })).rejects.toThrow();
    expect(useDeviceSessionStore.getState().session?.token).toBe('sess-2');
  });
});

it('passes the member client headers through', async () => {
  mockClientHeaders.mockResolvedValue({ 'x-duid': 'abc' });
  await expect(client.clientHeaders({ auth: true })).resolves.toEqual({ 'x-duid': 'abc' });
  expect(mockClientHeaders).toHaveBeenCalledWith({ auth: true });
});
