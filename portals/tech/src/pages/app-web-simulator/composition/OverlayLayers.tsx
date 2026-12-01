import type { CSSProperties } from 'react';
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_FAMILY, INK, inkOn, LEGIBLE_SHADOW, PLACE, SHADE, unit } from './look';
import { isAt, toMs, type Timeline, type TimelineBlur, type TimelineCue, type TimelineImage, type TimelineText, type Touch, type VideoAsset } from './timeline';

/** Everything laid over the recordings. Each layer draws only what is on screen at this moment. */

const useNow = (): { ms: number; width: number; height: number; fps: number; frame: number } => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  return { ms: toMs(frame, fps), width, height, fps, frame };
};

const RIPPLE_MS = 700;

/** A ring that spreads from each press. */
export function TouchLayer({ touches, color }: Readonly<{ touches: readonly Touch[]; color: string }>) {
  const now = useNow();
  const radius = unit(now, 62);
  const live = touches.filter((touch) => now.ms >= touch.at_ms && now.ms < touch.at_ms + RIPPLE_MS);
  return (
    <AbsoluteFill>
      {live.map((touch) => {
        const progress = (now.ms - touch.at_ms) / RIPPLE_MS;
        const size = radius * (0.5 + progress);
        return (
          <div
            key={touch.key}
            data-testid="touch"
            style={{
              position: 'absolute',
              left: touch.x * now.width - size / 2,
              top: touch.y * now.height - size / 2,
              width: size,
              height: size,
              borderRadius: '50%',
              border: `${unit(now, 5)}px solid ${color}`,
              backgroundColor: `${color}55`,
              opacity: 1 - progress,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
}

/** Regions hidden by hand, over anything the recording still shows. */
export function BlurLayer({ blurs }: Readonly<{ blurs: readonly TimelineBlur[] }>) {
  const now = useNow();
  return (
    <AbsoluteFill>
      {blurs
        .filter((blur) => isAt(blur, now.ms))
        .map((blur) => (
          <div
            key={blur.id}
            data-testid="blur"
            style={{
              position: 'absolute',
              left: blur.x * now.width,
              top: blur.y * now.height,
              width: blur.width * now.width,
              height: blur.height * now.height,
              backdropFilter: `blur(${blur.strength}px)`,
            }}
          />
        ))}
    </AbsoluteFill>
  );
}

/** Logos and pictures. */
export function ImageLayer({ images, assets }: Readonly<{ images: readonly TimelineImage[]; assets: readonly VideoAsset[] }>) {
  const now = useNow();
  const urls = new Map(assets.map((asset) => [asset.id, asset.url]));
  return (
    <AbsoluteFill>
      {images
        .filter((image) => isAt(image, now.ms) && urls.get(image.asset_id))
        .map((image) => (
          <Img
            key={image.id}
            src={String(urls.get(image.asset_id))}
            style={{ position: 'absolute', left: image.x * now.width, top: image.y * now.height, width: image.width * now.width, opacity: image.opacity }}
          />
        ))}
    </AbsoluteFill>
  );
}

function textMotion(text: TimelineText, sinceMs: number, frame: number, fps: number): CSSProperties {
  const fade = Math.min(1, sinceMs / 250);
  if (text.animation === 'SLIDE_UP') return { opacity: fade, transform: `translateY(${(1 - fade) * 40}px)` };
  if (text.animation === 'POP') return { transform: `scale(${spring({ frame, fps, config: { damping: 14 } })})` };
  return text.animation === 'FADE' ? { opacity: fade } : {};
}

function TextBlock({ text, accent }: Readonly<{ text: TimelineText; accent: string }>) {
  const now = useNow();
  const type: Record<TimelineText['style'], CSSProperties> = {
    TITLE: { fontSize: unit(now, 68), fontWeight: 800, lineHeight: 1.12, color: INK, textShadow: LEGIBLE_SHADOW },
    SUBTITLE: { fontSize: unit(now, 44), fontWeight: 600, lineHeight: 1.25, color: INK, textShadow: LEGIBLE_SHADOW },
    CALLOUT: { fontSize: unit(now, 42), fontWeight: 700, lineHeight: 1.25, color: inkOn(accent), backgroundColor: accent, borderRadius: unit(now, 18), padding: `${unit(now, 16)}px ${unit(now, 28)}px` },
  };
  const since = now.ms - text.start_ms;
  return (
    <AbsoluteFill style={{ alignItems: 'center', paddingLeft: '8%', paddingRight: '8%', textAlign: 'center', fontFamily: FONT_FAMILY, ...PLACE[text.position] }}>
      <div style={{ maxWidth: '100%', ...type[text.style], ...textMotion(text, since, Math.round((since / 1000) * now.fps), now.fps) }}>{text.text}</div>
    </AbsoluteFill>
  );
}

export function TextLayer({ texts, accent }: Readonly<{ texts: readonly TimelineText[]; accent: string }>) {
  const now = useNow();
  return (
    <AbsoluteFill>
      {texts
        .filter((text) => isAt(text, now.ms))
        .map((text) => (
          <TextBlock key={text.id} text={text} accent={accent} />
        ))}
    </AbsoluteFill>
  );
}

/** Which word of a cue is being said, by its share of the cue's time. */
export function spokenWord(cue: TimelineCue, ms: number, words: number): number {
  const progress = (ms - cue.start_ms) / Math.max(1, cue.end_ms - cue.start_ms);
  return Math.min(words - 1, Math.max(0, Math.floor(progress * words)));
}

function CueWords({ cue, ms, accent }: Readonly<{ cue: TimelineCue; ms: number; accent: string }>) {
  const words = cue.text.split(' ');
  const current = spokenWord(cue, ms, words.length);
  return (
    <>
      {words.map((word, index) => (
        // The words of one cue never move, so their place is their identity.
        <span key={`${index}-${word}`} style={index === current ? { color: accent } : undefined}>
          {`${word} `}
        </span>
      ))}
    </>
  );
}

export function CaptionLayer({ captions, accent }: Readonly<{ captions: Timeline['captions']; accent: string }>) {
  const now = useNow();
  const cue = captions.enabled ? captions.cues.find((entry) => isAt(entry, now.ms)) : undefined;
  if (!cue) return null;
  const boxed = captions.style === 'BOX';
  const box: CSSProperties = boxed ? { backgroundColor: SHADE, borderRadius: unit(now, 14), padding: `${unit(now, 10)}px ${unit(now, 22)}px` } : { textShadow: LEGIBLE_SHADOW };
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', padding: '0 7% 6%', textAlign: 'center', fontFamily: FONT_FAMILY }}>
      <div data-testid="caption" style={{ fontSize: unit(now, 40), fontWeight: 600, lineHeight: 1.3, color: INK, ...box }}>
        {captions.style === 'HIGHLIGHT' ? <CueWords cue={cue} ms={now.ms} accent={accent} /> : cue.text}
      </div>
    </AbsoluteFill>
  );
}

/** The intro and outro: the brand's colour, a title and a line under it. */
export function CardLayer({ card, color, frames }: Readonly<{ card: Timeline['brand']['intro']; color: string; frames: number }>) {
  const now = useNow();
  const opacity = interpolate(now.frame, [0, 10, frames - 8, frames], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: color, color: inkOn(color), justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '0 10%', fontFamily: FONT_FAMILY }}>
      <div style={{ opacity }}>
        <div style={{ fontSize: unit(now, 92), fontWeight: 800, lineHeight: 1.1 }}>{card.title}</div>
        {card.subtitle && <div style={{ fontSize: unit(now, 44), fontWeight: 500, marginTop: unit(now, 24) }}>{card.subtitle}</div>}
      </div>
    </AbsoluteFill>
  );
}

export function WatermarkLayer({ label }: Readonly<{ label: string }>) {
  const now = useNow();
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'flex-end', padding: '3%', fontFamily: FONT_FAMILY }}>
      <div style={{ fontSize: unit(now, 30), fontWeight: 800, color: INK, textShadow: LEGIBLE_SHADOW, opacity: 0.85 }}>{label}</div>
    </AbsoluteFill>
  );
}
