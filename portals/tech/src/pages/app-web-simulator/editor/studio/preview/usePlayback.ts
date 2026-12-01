import { useEffect, useState } from 'react';
import type { CallbackListener, PlayerRef } from '@remotion/player';

export interface Playback {
  frame: number;
  playing: boolean;
}

/** What the player is showing, kept current while it plays or is moved. Used only where it is drawn: it changes every frame. */
export function usePlayback(player: PlayerRef | null): Playback {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!player) return undefined;
    const onFrame: CallbackListener<'frameupdate'> = (event) => setFrame(event.detail.frame);
    const onSeek: CallbackListener<'seeked'> = (event) => setFrame(event.detail.frame);
    const onPlay = () => setPlaying(true);
    const onStop = () => setPlaying(false);
    setFrame(player.getCurrentFrame());
    setPlaying(player.isPlaying());
    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('seeked', onSeek);
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onStop);
    player.addEventListener('ended', onStop);
    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('seeked', onSeek);
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onStop);
      player.removeEventListener('ended', onStop);
    };
  }, [player]);
  return { frame, playing };
}
