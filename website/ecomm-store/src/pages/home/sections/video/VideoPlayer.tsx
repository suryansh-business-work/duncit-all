import { useRef, useState } from 'react';
import { Box } from '@mui/material';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { DuncitIconButton } from '@duncit/buttons';

import { StoreImage } from '../../../../components/StoreImage';
import { useStoreT } from '../../../../i18n';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import { PlayerBar, type PlayerState } from './PlayerBar';
import { youtubeId } from './source';

const FILL_SX = { position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 } as const;

interface VideoPlayerProps {
  src: string;
  poster: string;
  title: string;
}

/** A film file under the store's own controls. It starts playing as it mounts, as the shopper just asked for it. */
function FilePlayer({ src, title }: Readonly<Omit<VideoPlayerProps, 'poster'>>) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<PlayerState>({ playing: true, muted: false, time: 0, duration: 0 });
  const update = (change: Partial<PlayerState>) => setState((now) => ({ ...now, ...change }));
  const film = () => video.current as HTMLVideoElement;
  const toggle = () => {
    if (state.playing) film().pause();
    // A refused start leaves the button on "play", which is the answer.
    else film().play().catch(() => update({ playing: false }));
  };
  return (
    <Box ref={frame} sx={{ ...FILL_SX, bgcolor: T.navBar }}>
      <Box
        component="video"
        ref={video}
        src={src}
        aria-label={title}
        autoPlay
        playsInline
        onClick={toggle}
        onPlay={() => update({ playing: true })}
        onPause={() => update({ playing: false })}
        onLoadedMetadata={() => update({ duration: film().duration })}
        onTimeUpdate={() => update({ time: film().currentTime })}
        onVolumeChange={() => update({ muted: film().muted })}
        sx={{ ...FILL_SX, objectFit: 'contain' }}
      />
      <PlayerBar
        {...state}
        onToggle={toggle}
        onSeek={(seconds) => {
          film().currentTime = seconds;
          update({ time: seconds });
        }}
        onMute={() => {
          film().muted = !state.muted;
        }}
        onFullscreen={() => {
          // Phones without element full screen simply stay in the page.
          frame.current?.requestFullscreen?.().catch(() => undefined);
        }}
      />
    </Box>
  );
}

/** A poster with one big play button; the film (a file, or YouTube) loads only once it is pressed. */
export function VideoPlayer({ src, poster, title }: Readonly<VideoPlayerProps>) {
  const { t } = useStoreT();
  const [started, setStarted] = useState(false);
  const youtube = youtubeId(src);
  return (
    <Box sx={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: `${T.radius.card}px`, overflow: 'hidden', bgcolor: T.brandTint }}>
      {started ? null : (
        <>
          <StoreImage src={poster} alt="" width={960} height={540} sx={FILL_SX} />
          <DuncitIconButton
            aria-label={t('ecommStore.video.playNamed', { vars: { name: title } })}
            onClick={() => setStarted(true)}
            sx={{ position: 'absolute', inset: 0, m: 'auto', width: { xs: 72, md: 96 }, height: { xs: 72, md: 96 }, bgcolor: T.brand, color: T.onBrand, '&:hover': { bgcolor: T.navBar } }}
          >
            <PlayArrowRoundedIcon sx={{ fontSize: { xs: 40, md: 56 } }} />
          </DuncitIconButton>
        </>
      )}
      {started && youtube ? <Box component="iframe" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtube)}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" sx={FILL_SX} /> : null}
      {started && !youtube ? <FilePlayer src={src} title={title} /> : null}
    </Box>
  );
}
