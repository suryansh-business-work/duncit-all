import { forwardRef, useImperativeHandle } from 'react';
import { act } from '@testing-library/react';
import { vi } from 'vitest';
import type { PlayerRef } from '@remotion/player';

type Listener = (event: { detail: { frame: number } }) => void;

/** A player that keeps its place and tells who is listening, without decoding anything. */
export function fakePlayer() {
  const listeners = new Map<string, Set<Listener>>();
  const state = { frame: 0, playing: false };
  const emit = (name: string) => listeners.get(name)?.forEach((listener) => listener({ detail: { frame: state.frame } }));
  const player = {
    getCurrentFrame: () => state.frame,
    isPlaying: () => state.playing,
    seekTo: vi.fn((frame: number) => {
      state.frame = frame;
      emit('seeked');
    }),
    toggle: vi.fn(() => {
      state.playing = !state.playing;
      emit(state.playing ? 'play' : 'pause');
    }),
    addEventListener: (name: string, listener: Listener) => {
      listeners.set(name, (listeners.get(name) ?? new Set()).add(listener));
    },
    removeEventListener: (name: string, listener: Listener) => listeners.get(name)?.delete(listener),
  };
  return {
    player: player as unknown as PlayerRef,
    spies: player,
    /** Plays on to a frame, as a running video does. */
    playTo: (frame: number) =>
      act(() => {
        state.frame = frame;
        emit('frameupdate');
      }),
    end: () =>
      act(() => {
        state.playing = false;
        emit('ended');
      }),
    listening: () => [...listeners.values()].reduce((total, entry) => total + entry.size, 0),
  };
}

/** The player the mocked module hands out; each test starts a new one. */
export const stage = { current: fakePlayer() };

interface PlayerProps {
  durationInFrames: number;
  compositionWidth: number;
  compositionHeight: number;
  fps: number;
  acknowledgeRemotionLicense: boolean;
  inputProps: { recordings: unknown[] };
}

export const playerModule = () => ({
  Player: forwardRef<PlayerRef, PlayerProps>(function FakePlayer(props, ref) {
    useImperativeHandle(ref, () => stage.current.player, []);
    const { durationInFrames, compositionWidth, compositionHeight, acknowledgeRemotionLicense, inputProps } = props;
    return (
      <div
        data-testid="player"
        data-frames={durationInFrames}
        data-size={`${compositionWidth}x${compositionHeight}`}
        data-licence={String(acknowledgeRemotionLicense)}
        data-recordings={inputProps.recordings.length}
      />
    );
  }),
});
