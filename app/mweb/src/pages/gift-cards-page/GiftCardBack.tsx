import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { giftCardGradient } from './giftCardTheme';
import GiftCardScratch from './GiftCardScratch';
import { AMOUNT_SX } from '../../utils/lineSx';

const INK = '#fff';
const COVER_SX = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

interface Props {
  /** What picks the card's gradient — the same seed as its front. */
  seed: string;
  /** The picture behind the words, softened; empty keeps the gradient. */
  artworkUrl: string;
  amountLabel: string;
  code?: string;
  /** What the foil says when there is no code to scratch for yet. */
  sealedLabel?: string;
  /** How long the card lasts, when the screen knows it. */
  validityMonths?: number;
  revealed: boolean;
  onReveal: () => void;
}

/** The reverse of a gift card: what a pod is, and the code under its foil.
 * Native twin: GiftCardBack. */
export default function GiftCardBack({ seed, artworkUrl, amountLabel, code, sealedLabel, validityMonths, revealed, onReveal }: Readonly<Props>) {
  const { t } = useTranslation();
  const [artworkFailed, setArtworkFailed] = useState(false);
  const gradient = giftCardGradient(seed);
  const showArtwork = !!artworkUrl && !artworkFailed;
  const foilLabel = code
    ? t('mweb.giftCards.scratchHere')
    : (sealedLabel ?? t('mweb.giftCards.scratchAfterBuy'));

  return (
    <Box
      data-testid="gift-card-back"
      sx={{
        position: 'relative',
        height: '100%',
        overflow: 'hidden',
        borderRadius: `${radii.xs}px`,
        color: INK,
        // Nothing under a picture: a gradient there bleeds through as a line at the rounded edge.
        background: showArtwork ? 'none' : `linear-gradient(135deg, ${gradient.from} 0%, ${gradient.to} 100%)`,
      }}
    >
      {showArtwork && (
        <Box
          component="img"
          src={artworkUrl}
          alt={t('mweb.giftCards.cardBack')}
          onError={() => setArtworkFailed(true)}
          sx={{ ...COVER_SX, objectFit: 'cover', filter: 'blur(16px)', transform: 'scale(1.5)' }}
        />
      )}
      <Box sx={{ ...COVER_SX, bgcolor: MEDIA_SCRIM.text }} />
      <Stack
        sx={{ position: 'relative', height: '100%', pt: '14px', px: '20px', pb: `${spacing.md}px`, gap: `${spacing.xs}px`, justifyContent: 'space-between' }}
      >
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography component="span" sx={{ fontWeight: 700, fontSize: 17 }}>
            {t('mweb.giftCards.wordmark')}
          </Typography>
          <Typography component="span" sx={{ ...AMOUNT_SX, fontWeight: 700, fontSize: 17 }}>
            {amountLabel}
          </Typography>
        </Stack>
        <Box>
          <Typography component="p" sx={{ fontWeight: 700, fontSize: 15.5, mb: '2px' }}>
            {t('mweb.giftCards.podQuestion')}
          </Typography>
          <Typography variant="body2" sx={{ fontSize: 12.5, lineHeight: '17px' }}>
            {t('mweb.giftCards.podDefinition')}
          </Typography>
        </Box>
        <GiftCardScratch key={code} code={code} label={foilLabel} revealed={revealed} onReveal={onReveal} />
        <Typography variant="caption" sx={{ display: 'block', fontSize: 12 }}>
          {validityMonths
            ? t('mweb.giftCards.coinsNoteValid', { vars: { months: validityMonths } })
            : t('mweb.giftCards.coinsNote')}
        </Typography>
      </Stack>
    </Box>
  );
}
