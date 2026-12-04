import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import RrwebPlayer from 'rrweb-player';
import 'rrweb-player/dist/style.css';

/** What this page drives on rrweb-player: our own controls are the only ones shown. */
interface DrivenPlayer {
  goto: (timeOffset: number, play?: boolean) => void;
  setSpeed: (speed: number) => void;
  $destroy: () => void;
}

/** The player's constructor, typed to what is passed: its own props type is the whole Svelte component's. */
const Player = RrwebPlayer as unknown as new (options: { target: HTMLElement; props: Record<string, unknown> }) => DrivenPlayer;

interface Props {
  events: ReadonlyArray<{ timestamp: number }>;
  at: number;
  playing: boolean;
  speed: number;
  /** Changes on every jump; the replayer goes to `at` then. */
  seekToken: number;
  label: string;
}

/**
 * The mWeb DOM reconstruction, played by rrweb-player under the page's own
 * controls. Loaded lazily, so only this tab pays for the player's bundle.
 */
export default function DomStage({ events, at, playing, speed, seekToken, label }: Readonly<Props>) {
  const host = useRef<HTMLDivElement | null>(null);
  const player = useRef<DrivenPlayer | null>(null);
  const atRef = useRef(at);
  atRef.current = at;

  useEffect(() => {
    if (!host.current || events.length < 2) return undefined;
    const created = new Player({
      target: host.current,
      props: { events: [...events], autoPlay: false, showController: false, skipInactive: false, width: 360, height: 640 },
    });
    player.current = created;
    return () => {
      created.$destroy();
      player.current = null;
    };
  }, [events]);

  // A jump, a play or a pause: the replayer goes to the clock's time and runs or holds there.
  useEffect(() => {
    player.current?.goto(atRef.current, playing);
  }, [seekToken, playing]);

  useEffect(() => {
    player.current?.setSpeed(speed);
  }, [speed]);

  return <Box ref={host} role="region" aria-label={label} data-testid="clickstream-dom-stage" sx={{ maxWidth: '100%', overflow: 'auto' }} />;
}
