import { useState } from 'react';
import { Box, Stack } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { motion, radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { formatMoney, GIFT_CARD_RATIO, giftCardArtwork, MEDIA_SCRIM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { REDUCED_MOTION, transformEase } from '../../theme/motion';
import GiftCardBack from './GiftCardBack';
import GiftCardFace from './GiftCardFace';
import type { GiftCardScopeType } from './queries';

interface GiftCardVisualProps {
  scopeType: GiftCardScopeType;
  scopeCategoryId: string | null;
  /** Snapshot name — empty for SHOP cards, which localize their own title. */
  scopeName: string;
  /** The catalogue design's name — the card's title when set. */
  designName?: string;
  scopeImageUrl: string;
  /** Admin-uploaded card faces; empty on both keeps the gradient card. */
  artworkFrontUrl?: string;
  artworkBackUrl?: string;
  amount: number;
  currencySymbol: string;
  /** Owned cards only — it sits on the back, under the foil. */
  code?: string;
  /** What the foil says on a card with no code to scratch for. */
  sealedLabel?: string;
  /** How long the card lasts, named on the back when known. */
  validityMonths?: number;
  /** Dense variant for option tiles. Never flips: the tile is itself a button,
   * so a second control inside it would fight the tap. */
  compact?: boolean;
  testId?: string;
}

const COMPACT_HEIGHT = 118;
/** Room for the back's words at 360px; wider cards keep the artwork's 16:10. */
const CARD_MIN_HEIGHT = 216;
const HALF_FLIP = motion.slide / 2;

/** One side in the shared grid cell; the side turned away leaves the tab order
 * and the accessibility tree once it is edge-on. */
const faceSx = (shown: boolean) => ({
  gridArea: '1 / 1',
  position: 'relative',
  // A stated width: without it the minimum height would widen the 16:10 front past a narrow column.
  width: '100%',
  minWidth: 0,
  minHeight: CARD_MIN_HEIGHT,
  backfaceVisibility: 'hidden',
  borderRadius: `${radii.xs}px`,
  boxShadow: `0 14px 30px ${MEDIA_SCRIM.control}`,
  visibility: shown ? 'visible' : 'hidden',
  transition: `visibility 0s linear ${HALF_FLIP}ms`,
  [REDUCED_MOTION]: { transition: 'none' },
});

/**
 * THE gift card — the one visual every surface of the feature renders. It has
 * two sides: the value on the front; on the back what a pod is and, on an owned
 * card, the code under a scratch foil. Native twin: GiftCardVisual.
 */
export default function GiftCardVisual({
  artworkFrontUrl,
  artworkBackUrl,
  code,
  sealedLabel,
  validityMonths,
  compact = false,
  testId,
  ...face
}: Readonly<GiftCardVisualProps>) {
  const { t } = useTranslation();
  const [flipped, setFlipped] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const artwork = giftCardArtwork(artworkFrontUrl, artworkBackUrl);
  const front = <GiftCardFace {...face} artworkUrl={artwork.front} compact={compact} testId={testId} />;

  if (compact) {
    return <Box sx={{ position: 'relative', width: '100%', height: COMPACT_HEIGHT }}>{front}</Box>;
  }

  const flip = () => setFlipped((was) => !was);

  return (
    <Stack spacing={0.5} sx={{ width: '100%', maxWidth: 420, mx: 'auto' }}>
      {/* A tap anywhere on the card turns it; the button below does the same for a keyboard. */}
      <Box data-testid="gift-card-turner" role="presentation" onClick={flip} sx={{ perspective: '1200px', cursor: 'pointer' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            transformStyle: 'preserve-3d',
            transition: transformEase(motion.slide),
            transform: flipped ? 'rotateY(180deg)' : 'none',
            [REDUCED_MOTION]: { transition: 'none' },
          }}
        >
          <Box data-testid="gift-card-front-side" sx={{ ...faceSx(!flipped), aspectRatio: GIFT_CARD_RATIO }}>
            {front}
          </Box>
          <Box data-testid="gift-card-back-side" sx={{ ...faceSx(flipped), transform: 'rotateY(180deg)' }}>
            <GiftCardBack
              seed={face.scopeCategoryId || face.scopeName || face.scopeType}
              artworkUrl={artwork.back || artwork.front}
              amountLabel={formatMoney(face.amount, { symbol: face.currencySymbol })}
              code={code}
              sealedLabel={sealedLabel}
              validityMonths={validityMonths}
              revealed={revealed}
              onReveal={() => setRevealed(true)}
            />
          </Box>
        </Box>
      </Box>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <DuncitButton data-testid="gift-card-flip" variant="text" startIcon={<ReplayIcon />} onClick={flip} sx={{ minHeight: 44 }}>
          {flipped ? t('mweb.giftCards.seeFront') : t('mweb.giftCards.seeBack')}
        </DuncitButton>
        {flipped && code && !revealed && (
          <DuncitButton data-testid="gift-card-reveal" variant="text" startIcon={<VisibilityIcon />} onClick={() => setRevealed(true)} sx={{ minHeight: 44 }}>
            {t('mweb.giftCards.revealCode')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
