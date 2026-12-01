/**
 * Nobody is recorded without being asked: the recorder starts on the other
 * person's yes and on nothing else, they are told while it runs, and their
 * "stop" really stops it.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ASK_WAIT_MS, useRecordingConsent } from '../src/staff-chat/useRecordingConsent';

type Handler = (payload: unknown) => void;

const fakeSocket = () => {
  const handlers = new Map<string, Set<Handler>>();
  return {
    emit: vi.fn(),
    on: (event: string, handler: Handler) => handlers.set(event, (handlers.get(event) ?? new Set()).add(handler)),
    off: (event: string, handler: Handler) => handlers.get(event)?.delete(handler),
    receive: (event: string, payload: unknown) => {
      for (const handler of handlers.get(event) ?? []) handler(payload);
    },
  };
};

const PEER = 'u-peer';
const toggleRecorder = vi.fn();
let socket: ReturnType<typeof fakeSocket>;

const mount = (over: Partial<{ connected: boolean; recording: boolean; peerId: string | null; socket: unknown }> = {}) =>
  renderHook((props: { connected: boolean; recording: boolean; peerId: string | null; socket: unknown }) => useRecordingConsent({ ...props, socket: props.socket as never, toggleRecorder }), {
    initialProps: { socket, peerId: PEER, connected: true, recording: false, ...over },
  });

const base = () => ({ socket, peerId: PEER, connected: true, recording: false });
const receive = (event: string, payload: unknown) => act(() => socket.receive(event, payload));

beforeEach(() => {
  vi.useFakeTimers();
  socket = fakeSocket();
  toggleRecorder.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('asking', () => {
  it('asks instead of recording', () => {
    const { result } = mount();
    act(() => result.current.toggle());
    expect(socket.emit).toHaveBeenCalledWith('call_record_ask', { to: PEER });
    expect(result.current.ask).toBe('WAITING');
    expect(toggleRecorder).not.toHaveBeenCalled();
  });

  it('records on their yes', () => {
    const { result } = mount();
    act(() => result.current.toggle());
    receive('call_record_reply', { from: PEER, allowed: true });
    expect(toggleRecorder).toHaveBeenCalledTimes(1);
    expect(result.current.ask).toBe('IDLE');
  });

  it('does not record on their no, and says so until it is put away', () => {
    const { result } = mount();
    act(() => result.current.toggle());
    receive('call_record_reply', { from: PEER, allowed: false });
    expect(toggleRecorder).not.toHaveBeenCalled();
    expect(result.current.ask).toBe('REFUSED');
    act(() => result.current.dismiss());
    expect(result.current.ask).toBe('IDLE');
  });

  it('says when nobody answered, records nothing, and still takes a late yes', () => {
    const { result } = mount();
    act(() => result.current.toggle());
    act(() => vi.advanceTimersByTime(ASK_WAIT_MS));
    expect(result.current.ask).toBe('NO_ANSWER');
    expect(toggleRecorder).not.toHaveBeenCalled();
    receive('call_record_reply', { from: PEER, allowed: true });
    expect(toggleRecorder).toHaveBeenCalledTimes(1);
  });

  it('ignores a yes nobody asked for', () => {
    mount();
    receive('call_record_reply', { from: PEER, allowed: true });
    expect(toggleRecorder).not.toHaveBeenCalled();
  });

  it('ignores a yes from somebody who is not on this call', () => {
    const { result } = mount();
    act(() => result.current.toggle());
    receive('call_record_reply', { from: 'u-stranger', allowed: true });
    expect(toggleRecorder).not.toHaveBeenCalled();
    expect(result.current.ask).toBe('WAITING');
  });

  it('does not stop a take that is already running when a second yes arrives', () => {
    const { result, rerender } = mount();
    act(() => result.current.toggle());
    rerender({ ...base(), recording: true });
    receive('call_record_reply', { from: PEER, allowed: true });
    expect(toggleRecorder).not.toHaveBeenCalled();
  });

  it.each([{ connected: false }, { peerId: null }])('asks nobody when there is no call (%o)', (over) => {
    const { result } = mount(over);
    act(() => result.current.toggle());
    expect(socket.emit).not.toHaveBeenCalled();
    expect(result.current.ask).toBe('IDLE');
  });

  it('asks again for every take', () => {
    const { result, rerender } = mount({ recording: true });
    act(() => result.current.toggle());
    expect(toggleRecorder).toHaveBeenCalledTimes(1);
    rerender(base());
    socket.emit.mockClear();
    act(() => result.current.toggle());
    expect(socket.emit).toHaveBeenCalledWith('call_record_ask', { to: PEER });
    expect(toggleRecorder).toHaveBeenCalledTimes(1);
  });

  it('survives having no socket', () => {
    const { result } = mount({ socket: null });
    act(() => result.current.toggle());
    act(() => result.current.reply(true));
    act(() => result.current.stopPeer());
    expect(toggleRecorder).not.toHaveBeenCalled();
  });
});

describe('being asked', () => {
  it.each([true, false])('answers %s and puts the question away', (allowed) => {
    const { result } = mount();
    receive('call_record_ask', { from: PEER });
    expect(result.current.asked).toBe(true);
    act(() => result.current.reply(allowed));
    expect(socket.emit).toHaveBeenCalledWith('call_record_reply', { to: PEER, allowed });
    expect(result.current.asked).toBe(false);
  });

  it('is told while they record and when they stop, and can ask them to stop', () => {
    const { result } = mount();
    receive('call_record_state', { from: PEER, recording: true });
    expect(result.current.peerRecording).toBe(true);
    act(() => result.current.stopPeer());
    expect(socket.emit).toHaveBeenCalledWith('call_record_stop', { to: PEER });
    expect(result.current.peerRecording).toBe(true);
    receive('call_record_state', { from: PEER, recording: false });
    expect(result.current.peerRecording).toBe(false);
  });

  it('shows nothing in a tab that is not on the call', () => {
    const { result } = mount({ connected: false });
    receive('call_record_ask', { from: PEER });
    expect(result.current.asked).toBe(false);
  });

  it('forgets the question when the call ends', () => {
    const { result, rerender } = mount();
    receive('call_record_ask', { from: PEER });
    receive('call_record_state', { from: PEER, recording: true });
    rerender({ ...base(), connected: false });
    expect(result.current.asked).toBe(false);
    expect(result.current.peerRecording).toBe(false);
  });
});

describe('recording', () => {
  it('tells them when it starts and when it stops, and says nothing before', () => {
    const { rerender } = mount();
    expect(socket.emit).not.toHaveBeenCalled();
    rerender({ ...base(), recording: true });
    rerender(base());
    expect(socket.emit.mock.calls).toEqual([
      ['call_record_state', { to: PEER, recording: true }],
      ['call_record_state', { to: PEER, recording: false }],
    ]);
  });

  it('stops when they say stop, and only while it runs', () => {
    const { rerender } = mount();
    receive('call_record_stop', { from: PEER });
    expect(toggleRecorder).not.toHaveBeenCalled();
    rerender({ ...base(), recording: true });
    receive('call_record_stop', { from: PEER });
    expect(toggleRecorder).toHaveBeenCalledTimes(1);
  });
});
