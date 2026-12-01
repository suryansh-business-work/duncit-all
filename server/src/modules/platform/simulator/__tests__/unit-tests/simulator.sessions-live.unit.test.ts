import { logs } from '@observability/log';
import { getIo } from '@realtime/io';
import { FrameParser, LIVE_EVENTS, LiveHub, emitSessionEvents, toRoom, liveHub, liveRoom } from '../../sessions/simulatorLive';
import { workerFetch } from '../../worker/simulatorWorker.client';
import type { WorkerEvent, WorkerSessionInfo } from '../../worker/simulatorWorker.types';

jest.mock('@realtime/io', () => ({ getIo: jest.fn() }));
jest.mock('../../worker/simulatorWorker.client', () => ({ workerFetch: jest.fn() }));

const fetchMock = workerFetch as jest.Mock;
const ioMock = getIo as jest.Mock;

const frame = (text: string): Buffer => {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(text.length, 0);
  return Buffer.concat([head, Buffer.from(text)]);
};

const texts = (frames: Buffer[]): string[] => frames.map(String);

/** A stream a test feeds by hand; it stops, as the real one does, when it is aborted. */
function feed() {
  const waiting: ((value: IteratorResult<Uint8Array>) => void)[] = [];
  const ready: Uint8Array[] = [];
  let signal: AbortSignal | undefined;
  let fail: (error: Error) => void = () => undefined;
  const next = () =>
    new Promise<IteratorResult<Uint8Array>>((resolve, reject) => {
      fail = reject;
      const chunk = ready.shift();
      if (chunk) resolve({ value: chunk, done: false });
      else waiting.push(resolve);
    });
  fetchMock.mockImplementation(async (_kind: string, _path: string, options: { signal: AbortSignal }) => {
    signal = options.signal;
    signal.addEventListener('abort', () => fail(new Error('aborted')));
    return { body: { [Symbol.asyncIterator]: () => ({ next }) } };
  });
  return {
    push: (chunk: Uint8Array) => {
      const taker = waiting.shift();
      if (taker) taker({ value: chunk, done: false });
      else ready.push(chunk);
    },
    close: () => waiting.shift()?.({ value: undefined, done: true }),
    aborted: () => signal?.aborted === true,
  };
}

const turns = async () => {
  for (let turn = 0; turn < 3; turn += 1) await new Promise((resolve) => setImmediate(resolve));
};

let warn: jest.SpyInstance;

beforeEach(() => {
  fetchMock.mockReset();
  ioMock.mockReset();
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

describe('FrameParser', () => {
  it('gives back whole frames from one chunk that holds several', () => {
    expect(texts(new FrameParser().push(Buffer.concat([frame('one'), frame('two')])))).toEqual(['one', 'two']);
  });

  it('waits for the rest of a frame cut in its header and in its body', () => {
    const parser = new FrameParser();
    const bytes = frame('picture');
    expect(parser.push(bytes.subarray(0, 2))).toEqual([]);
    expect(parser.push(bytes.subarray(2, 7))).toEqual([]);
    expect(texts(parser.push(Buffer.concat([bytes.subarray(7), frame('next').subarray(0, 5)])))).toEqual(['picture']);
    expect(texts(parser.push(frame('next').subarray(5)))).toEqual(['next']);
  });

  it('keeps an empty frame as a frame', () => {
    expect(texts(new FrameParser().push(frame('')))).toEqual(['']);
  });

  it('accepts exactly 12 MB and refuses one byte more', () => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(12 * 1024 * 1024, 0);
    expect(new FrameParser().push(head)).toEqual([]);
    head.writeUInt32BE(12 * 1024 * 1024 + 1, 0);
    expect(() => new FrameParser().push(head)).toThrow('not readable');
  });
});

describe('LiveHub', () => {
  it('reads one stream however many people watch, and sends them its frames', async () => {
    const stream = feed();
    const emit = jest.fn();
    const hub = new LiveHub(emit);
    hub.watch('s1', 'a');
    hub.watch('s1', 'b');
    hub.watch('s1', 'b');
    stream.push(frame('jpeg'));
    await turns();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0].slice(0, 2)).toEqual(['browser', '/sessions/s1/frames?fps=12']);
    expect(hub.viewers('s1')).toBe(2);
    expect(emit).toHaveBeenCalledWith('s1', LIVE_EVENTS.frame, { session_id: 's1', frame: Buffer.from('jpeg') });
    hub.unwatch('s1', 'a');
    hub.unwatch('s1', 'b');
  });

  it('closes the stream with its last viewer, quietly', async () => {
    const stream = feed();
    const emit = jest.fn();
    const hub = new LiveHub(emit);
    hub.watch('s1', 'a');
    hub.watch('s1', 'b');
    await turns();
    hub.unwatch('s1', 'a');
    expect(stream.aborted()).toBe(false);
    hub.unwatch('s1', 'b');
    await turns();
    expect(stream.aborted()).toBe(true);
    expect(hub.viewers('s1')).toBe(0);
    expect(emit).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not let a stream that was closed end the one opened after it', async () => {
    feed();
    const emit = jest.fn();
    const hub = new LiveHub(emit);
    hub.watch('s1', 'a');
    await turns();
    hub.unwatch('s1', 'a');
    feed();
    hub.watch('s1', 'a');
    await turns();
    expect(hub.viewers('s1')).toBe(1);
    expect(emit).not.toHaveBeenCalled();
    hub.unwatch('s1', 'a');
  });

  it('tells the viewers and forgets them when the worker ends the stream', async () => {
    const stream = feed();
    const emit = jest.fn();
    const hub = new LiveHub(emit);
    hub.watch('s1', 'a');
    await turns();
    stream.close();
    await turns();
    expect(emit).toHaveBeenCalledWith('s1', LIVE_EVENTS.ended, { session_id: 's1' });
    expect(hub.viewers('s1')).toBe(0);
    expect(warn).toHaveBeenCalledWith('simulator', 'live', expect.objectContaining({ session: 's1' }));
  });

  it('ends for the viewers when the worker cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('not connected'));
    const emit = jest.fn();
    const hub = new LiveHub(emit);
    hub.watch('s1', 'a');
    await turns();
    expect(emit).toHaveBeenCalledWith('s1', LIVE_EVENTS.ended, { session_id: 's1' });
  });

  it('ignores somebody leaving a session nobody watches', () => {
    liveHub.unwatch('s1', 'a');
    expect(liveHub.viewers('s1')).toBe(0);
  });
});

describe('what goes to the room', () => {
  it('lets a slow viewer miss a frame and nothing else', () => {
    const emit = jest.fn();
    const volatileEmit = jest.fn();
    ioMock.mockReturnValue({ to: () => ({ emit, volatile: { emit: volatileEmit } }) });
    toRoom('s1', LIVE_EVENTS.frame, 'frame');
    toRoom('s1', LIVE_EVENTS.ended, 'ended');
    expect(volatileEmit.mock.calls).toEqual([[LIVE_EVENTS.frame, 'frame']]);
    expect(emit.mock.calls).toEqual([[LIVE_EVENTS.ended, 'ended']]);
  });

  it('sends a session its own events', () => {
    const emit = jest.fn();
    const to = jest.fn(() => ({ emit, volatile: { emit: jest.fn() } }));
    ioMock.mockReturnValue({ to });
    const event: WorkerEvent = { seq: 1, at: '2026-12-01T10:00:00Z', category: 'CONSOLE', type: 'LOG', actor: 'SYSTEM', data: {} };
    const now = { id: 's1', url: 'https://duncit.com' } as WorkerSessionInfo;
    emitSessionEvents('s1', [event], now);
    expect(liveRoom('s1')).toBe('simulator:s1');
    expect(to).toHaveBeenCalledWith('simulator:s1');
    expect(emit).toHaveBeenCalledWith(LIVE_EVENTS.events, { session_id: 's1', events: [event], info: now });
  });

  it('goes on without a socket server', () => {
    const debug = jest.spyOn(logs.server, 'debug').mockImplementation(() => undefined);
    ioMock.mockImplementation(() => {
      throw new Error('Socket.io not initialised');
    });
    expect(() => emitSessionEvents('s1', [], {} as WorkerSessionInfo)).not.toThrow();
    expect(debug).toHaveBeenCalledWith('simulator', 'live', { error: expect.any(Error) });
    debug.mockRestore();
  });
});
