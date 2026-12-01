import type { CSSProperties } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ReelLowerThird } from '../types';
import { contrastOn } from './captions';
import { FONT_FAMILY } from './fonts';
import { stripEntrance } from './motion';

/**
 * A name strip: who or what is on screen, low on one side.
 *
 * It sits above the band a network's own interface covers (see SAFE_ZONE), and
 * is sized in the composition's pixels like every other word of the reel. The
 * strip is the brand's colour when there is one, and otherwise dark enough to
 * read over any footage.
 */

const DARK = '#111111';
const BAR: CSSProperties = { padding: '22px 34px', borderRadius: 18, maxWidth: '72%' };
const LINE: CSSProperties = { fontFamily: FONT_FAMILY, overflowWrap: 'anywhere' };

interface Props {
  strip: ReelLowerThird;
  /** How long it is on screen. */
  frames: number;
  /** The brand's primary colour; empty for none. */
  accent: string;
}

export function LowerThirdLayer({ strip, frames, accent }: Readonly<Props>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const background = accent || DARK;
  const right = strip.side === 'RIGHT';
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: right ? 'flex-end' : 'flex-start', padding: '0 6% 26%' }}>
      <div style={{ ...BAR, backgroundColor: background, color: contrastOn(background), ...stripEntrance(frame, frames, fps, right) }} data-testid="reel-lower-third">
        <div style={{ ...LINE, fontSize: 48, fontWeight: 800, lineHeight: 1.15 }}>{strip.title}</div>
        {strip.subtitle && <div style={{ ...LINE, fontSize: 34, fontWeight: 500, lineHeight: 1.3 }}>{strip.subtitle}</div>}
      </div>
    </AbsoluteFill>
  );
}
