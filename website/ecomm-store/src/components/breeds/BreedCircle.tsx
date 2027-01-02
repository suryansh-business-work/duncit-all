import { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

import type { StoreBreed } from '../../graphql/breeds';
import { useStoreT } from '../../i18n';
import { withMotion } from '../../theme/motion';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { StoreImage } from '../StoreImage';

const POP_SX = {
  '@keyframes breedPop': { '0%': { transform: 'scale(1)' }, '35%': { transform: 'scale(0.9)' }, '70%': { transform: 'scale(1.06)' }, '100%': { transform: 'scale(1)' } },
  animation: 'breedPop 420ms ease-out',
} as const;

const PLUS_SX = {
  position: 'absolute',
  left: '50%',
  top: '18%',
  px: '12px',
  borderRadius: `${T.radius.pill}px`,
  bgcolor: T.brand,
  color: T.onBrand,
  fontWeight: 700,
  fontSize: '1.25rem',
  opacity: 0,
  pointerEvents: 'none',
  ...withMotion({
    '@keyframes breedPlus': { '0%': { opacity: 0, transform: 'translate(-50%, 12px)' }, '20%': { opacity: 1 }, '70%': { opacity: 1 }, '100%': { opacity: 0, transform: 'translate(-50%, -44px)' } },
    animation: 'breedPlus 900ms ease-out',
  }),
} as const;

const TICK_SX = { position: 'absolute', right: '6%', bottom: '4%', width: 32, height: 32, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: T.brand, color: T.onBrand } as const;

interface BreedCircleProps {
  breed: StoreBreed;
  mine: boolean;
  /** Nobody is signed in: a tap asks for that first, so nothing is counted yet. */
  locked?: boolean;
  onToggle: (breed: StoreBreed) => void;
}

/** A breed's round photo with its name and count. A tap says "I have one": the count goes up and a +1 floats off; another tap takes it back. */
export function BreedCircle({ breed, mine, locked = false, onToggle }: Readonly<BreedCircleProps>) {
  const { t } = useStoreT();
  /** Taps that added a vote here: each one plays the +1 afresh. */
  const [added, setAdded] = useState(0);
  const tap = () => {
    if (!mine && !locked) setAdded((count) => count + 1);
    onToggle(breed);
  };
  const count = breed.votes > 0 ? t('ecommStore.breeds.votes', { count: breed.votes }) : t('ecommStore.breeds.beFirst');
  return (
    <ButtonBase
      onClick={tap}
      aria-pressed={mine}
      aria-haspopup={locked ? 'dialog' : undefined}
      aria-label={t('ecommStore.breeds.haveOne', { vars: { name: breed.name, count } })}
      sx={{ display: 'block', width: '100%', textAlign: 'center', borderRadius: `${T.radius.card}px`, fontFamily: 'inherit', color: T.ink, '&:hover .breed-photo': { borderColor: T.ink } }}
    >
      <Box sx={{ position: 'relative' }}>
        <Box
          key={added}
          className="breed-photo"
          sx={{ aspectRatio: '1', borderRadius: '50%', overflow: 'hidden', bgcolor: T.brandTint, border: 3, borderColor: mine ? T.brand : 'transparent', transition: 'border-color 160ms ease', ...(added > 0 ? withMotion(POP_SX) : {}) }}
        >
          <StoreImage src={breed.image_url} alt="" width={200} height={200} sx={{ objectFit: 'cover', objectPosition: '50% 20%' }} />
        </Box>
        {added > 0 ? (
          <Box key={`plus-${added}`} aria-hidden sx={PLUS_SX}>
            +1
          </Box>
        ) : null}
        {mine ? (
          <Box aria-hidden sx={TICK_SX}>
            <CheckRoundedIcon fontSize="small" />
          </Box>
        ) : null}
      </Box>
      <Typography component="span" sx={{ display: 'block', mt: '12px', fontWeight: 600, lineHeight: 1.25 }}>
        {breed.name}
      </Typography>
      <Typography component="span" sx={{ display: 'block', mt: '2px', color: T.muted, fontSize: '0.9375rem' }}>
        {count}
      </Typography>
    </ButtonBase>
  );
}
