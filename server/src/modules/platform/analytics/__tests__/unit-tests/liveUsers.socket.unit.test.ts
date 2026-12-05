import { EventEmitter } from 'node:events';
import { getIo } from '@realtime/io';
import { UserModel } from '@modules/access/user/user.model';
import { AppSessionModel } from '../../appSession.model';
import { resetLiveCache } from '../../liveUsers/liveUsers.dashboard';
import { LIVE_CHANGED, LIVE_ROOM, attachLiveUsersHandlers, stopTicker, tick } from '../../liveUsers/liveUsers.socket';

/**
 * The live signal: only a socket with a dashboard role joins the room, the
 * room hears `live_users:changed` only when the fingerprint moves, and the
 * ticker stops when nobody is watching. The socket never carries a figure.
 */

jest.mock('@realtime/io', () => ({ getIo: jest.fn() }));
jest.mock('../../liveUsers/liveUsers.dashboard', () => ({ LIVE_CACHE_MS: 15_000, resetLiveCache: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), info: jest.fn() } } }));

const rooms = new Map<string, Set<string>>();
const emit = jest.fn();
const io = Object.assign(new EventEmitter(), {
  sockets: { adapter: { rooms } },
  to: jest.fn(() => ({ emit })),
});

class FakeSocket extends EventEmitter {
  constructor(public id: string, public roles: string[]) {
    super();
  }
  join(room: string) {
    rooms.set(room, (rooms.get(room) ?? new Set()).add(this.id));
  }
  leave(room: string) {
    rooms.get(room)?.delete(this.id);
  }
}

let accounts = 10;
let active = 2;

beforeAll(() => {
  jest.mocked(getIo).mockReturnValue(io as never);
  attachLiveUsersHandlers();
});

beforeEach(() => {
  rooms.clear();
  emit.mockClear();
  jest.mocked(resetLiveCache).mockClear();
  stopTicker();
  accounts = 10;
  active = 2;
  jest.spyOn(UserModel, 'countDocuments').mockImplementation((() => Promise.resolve(accounts)) as never);
  jest.spyOn(UserModel, 'findOne').mockImplementation((() => ({ sort: () => ({ select: () => ({ lean: () => Promise.resolve({ _id: 'u-newest' }) }) }) })) as never);
  jest.spyOn(AppSessionModel, 'countDocuments').mockImplementation((() => Promise.resolve(active)) as never);
});

afterAll(() => stopTicker());

const connect = (roles: string[]) => {
  const socket = new FakeSocket(`s-${Math.random()}`, roles);
  io.emit('connection', socket);
  return socket;
};

const ask = (socket: FakeSocket, event: string) =>
  new Promise<{ ok: boolean; error?: string }>((resolve) => socket.emit(event, {}, resolve));

describe('watching', () => {
  it('lets a dashboard role join the room', async () => {
    const socket = connect(['USER', 'ANALYTICS_MANAGER']);
    expect(await ask(socket, 'live_users:watch')).toEqual({ ok: true });
    expect(rooms.get(LIVE_ROOM)?.has(socket.id)).toBe(true);
  });

  it('refuses a socket without a dashboard role', async () => {
    const socket = connect(['USER', 'SUPPORT_USER']);
    expect(await ask(socket, 'live_users:watch')).toEqual({ ok: false, error: 'FORBIDDEN' });
    expect(rooms.get(LIVE_ROOM)?.has(socket.id) ?? false).toBe(false);
  });

  it('leaves the room on unwatch, and works without an acknowledgement', async () => {
    const socket = connect(['SUPER_ADMIN']);
    socket.emit('live_users:watch', {});
    expect(rooms.get(LIVE_ROOM)?.has(socket.id)).toBe(true);
    expect(await ask(socket, 'live_users:unwatch')).toEqual({ ok: true });
    expect(rooms.get(LIVE_ROOM)?.has(socket.id)).toBe(false);
  });
});

describe('ticks', () => {
  it('signals the room the first time, then only when the fingerprint moves', async () => {
    await ask(connect(['SUPER_ADMIN']), 'live_users:watch');
    await tick();
    expect(io.to).toHaveBeenCalledWith(LIVE_ROOM);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(LIVE_CHANGED, { at: expect.any(String) });
    // Kept readings predate the change, so they are dropped before the room re-reads.
    expect(resetLiveCache).toHaveBeenCalledTimes(1);
    await tick();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(resetLiveCache).toHaveBeenCalledTimes(1);
    accounts = 11;
    await tick();
    expect(emit).toHaveBeenCalledTimes(2);
    active = 3;
    await tick();
    expect(emit).toHaveBeenCalledTimes(3);
  });

  it('checks on its own every 15 seconds once someone watches', async () => {
    jest.useFakeTimers();
    try {
      await ask(connect(['SUPER_ADMIN']), 'live_users:watch');
      expect(emit).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(15_000);
      expect(emit).toHaveBeenCalledTimes(1);
      accounts = 11;
      await jest.advanceTimersByTimeAsync(15_000);
      expect(emit).toHaveBeenCalledTimes(2);
    } finally {
      stopTicker();
      jest.useRealTimers();
    }
  });

  it('reads nothing and signals nobody when the room is empty', async () => {
    await tick();
    expect(UserModel.countDocuments).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('logs a failed read and keeps the room for the next tick', async () => {
    const { logs } = jest.requireMock('@observability/log');
    await ask(connect(['SUPER_ADMIN']), 'live_users:watch');
    jest.spyOn(UserModel, 'countDocuments').mockImplementationOnce((() => Promise.reject(new Error('db down'))) as never);
    await tick();
    expect(logs.server.error).toHaveBeenCalledWith('liveUsers.socket', 'tick', expect.objectContaining({ error: expect.any(Error) }));
    expect(emit).not.toHaveBeenCalled();
    await tick();
    expect(emit).toHaveBeenCalledTimes(1);
  });
});
