import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ReelAsset, ReelEndCard } from '../types';
import { contrastOn } from './captions';
import { FONT_FAMILY } from './fonts';
import { entranceStyle, logoEntrance } from './motion';

/**
 * The closing card: the logo arriving, the headline, the button and the address
 * to type. Nothing in a video can be pressed, so the button is a picture of one
 * and the address is always readable beside it.
 */

const BUTTON_DELAY = 10;
const LINK_DELAY = 18;

interface Props {
  card: ReelEndCard;
  logo: ReelAsset | undefined;
  /** The brand's primary colour, for the button; empty for none. */
  accent: string;
}

export function EndCardLayer({ card, logo, accent }: Readonly<Props>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const button = accent || card.color;
  return (
    <AbsoluteFill
      style={{ backgroundColor: card.background, color: card.color, alignItems: 'center', justifyContent: 'center', gap: 56, padding: '0 9%', textAlign: 'center', fontFamily: FONT_FAMILY }}
      data-testid="reel-end-card"
    >
      {logo && <Img src={logo.url} crossOrigin="anonymous" alt="" style={{ width: '42%', ...logoEntrance(card.logo_animation, frame, fps) }} />}
      {card.headline && <div style={{ fontSize: 84, fontWeight: 900, lineHeight: 1.1, overflowWrap: 'anywhere', ...entranceStyle('SLIDE_UP', frame, fps) }}>{card.headline}</div>}
      {card.button_label && (
        <div
          style={{
            backgroundColor: button,
            color: contrastOn(button),
            fontSize: 54,
            fontWeight: 800,
            padding: '30px 68px',
            borderRadius: 999,
            ...entranceStyle('POP', Math.max(0, frame - BUTTON_DELAY), fps),
          }}
        >
          {card.button_label}
        </div>
      )}
      {card.link_text && <div style={{ fontSize: 44, fontWeight: 600, ...entranceStyle('FADE', Math.max(0, frame - LINK_DELAY), fps) }}>{card.link_text}</div>}
    </AbsoluteFill>
  );
}
