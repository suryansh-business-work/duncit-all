import { useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { formatMoney, MEDIA_SCRIM } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { giftCardGradient } from './giftCardTheme';
import type { GiftCardScopeType } from './queries';

export interface GiftCardFaceProps {
  scopeType: GiftCardScopeType;
  scopeCategoryId: string | null;
  /** Snapshot name — empty for SHOP cards, which localize their own title. */
  scopeName: string;
  /** The catalogue design's name — when set, it is the card's title. */
  designName?: string;
  /** The small scope icon, drawn only on a gradient front (artwork replaces it). */
  scopeImageUrl: string;
  /** The uploaded front artwork; empty falls back to the gradient design. */
  artworkUrl: string;
  amount: number;
  currencySymbol: string;
  compact?: boolean;
  testId?: string;
}

/** Sits under the copy so white text stays readable over any uploaded photo. */
const ARTWORK_SCRIM = MEDIA_SCRIM.text;

const GRADIENT_SHEEN =
  'radial-gradient(circle at 85% -20%, rgba(255,255,255,0.30) 0%, transparent 55%), radial-gradient(circle at -10% 110%, rgba(255,255,255,0.12) 0%, transparent 45%)';

/**
 * The FRONT of the gift card (the reverse is GiftCardBack). With artwork it renders the uploaded image full
 * bleed under a scrim; without it, the generated gradient card the feature has
 * always drawn. An artwork URL that fails to load falls back to the gradient,
 * so a deleted upload never leaves a blank card behind.
 */
export default function GiftCardFace({
  scopeType,
  scopeCategoryId,
  scopeName,
  designName,
  scopeImageUrl,
  artworkUrl,
  amount,
  currencySymbol,
  compact = false,
  testId,
}: Readonly<GiftCardFaceProps>) {
  const { t } = useTranslation();
  const [artworkFailed, setArtworkFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  // SHOP cards carry no category, so the scope type itself seeds the palette.
  const gradient = giftCardGradient(scopeCategoryId || scopeName || scopeType);
  const themeTitle = scopeType === 'SHOP' ? t('mweb.giftCards.shopTheme') : scopeName;
  const title = designName || themeTitle;
  const showArtwork = !!artworkUrl && !artworkFailed;
  const showIcon = !showArtwork && !!scopeImageUrl && !iconFailed;
  const iconSize = compact ? 28 : 38;
  // A catalogue design is drawn as the approved card: its name, then what it buys.
  const designed = !!designName && !compact;
  const padding = compact ? 1.5 : '18px 20px';

  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        borderRadius: `${radii.xs}px`,
        p: padding,
        color: '#fff',
        background: `linear-gradient(135deg, ${gradient.from} 0%, ${gradient.to} 100%)`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {showArtwork && (
        <Box
          component="img"
          src={artworkUrl}
          alt={t('mweb.giftCards.cardFront')}
          onError={() => setArtworkFailed(true)}
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      {/* Decorative only: a scrim over artwork, the sheen over the gradient. */}
      <Box
        sx={{ position: 'absolute', inset: 0, background: showArtwork ? ARTWORK_SCRIM : GRADIENT_SHEEN }}
      />
      <Stack
        direction="row"
        spacing={1}
        sx={{
          justifyContent: "space-between",
          alignItems: "flex-start",
          zIndex: 1
        }}>
        <Box sx={{ minWidth: 0 }}>
          {!designed && (
            <Typography variant="overline" sx={{ opacity: showArtwork ? 1 : 0.85, letterSpacing: 1.2, lineHeight: 1.6, display: 'block' }}>
              {t('mweb.giftCards.title')}
            </Typography>
          )}
          <Typography variant={compact ? 'body2' : 'subtitle1'} noWrap sx={{ fontWeight: 700, fontSize: compact ? undefined : 17 }}>
            {title}
          </Typography>
          {designed && (
            <Typography sx={{ fontSize: 12.5, mt: '2px' }}>{t('mweb.giftCards.forAnyPod')}</Typography>
          )}
        </Box>
        {showIcon && (
          <Box
            component="img"
            src={scopeImageUrl}
            alt=""
            onError={() => setIconFailed(true)}
            sx={{
              width: iconSize,
              height: iconSize,
              objectFit: 'contain',
              flexShrink: 0,
              borderRadius: `${radii.xs}px`,
              bgcolor: 'rgba(255,255,255,0.16)',
              p: 0.5,
            }}
          />
        )}
      </Stack>
      <Typography variant={compact ? 'h6' : 'h4'} sx={{ zIndex: 1, fontWeight: 700, lineHeight: compact ? 1.1 : '36px', fontSize: compact ? undefined : 32 }}>
        {formatMoney(amount, { symbol: currencySymbol })}
      </Typography>
    </Box>
  );
}
