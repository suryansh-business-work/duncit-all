import { Link as RouterLink } from 'react-router';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';

import { SmartLink } from '../../../../components/SmartLink';
import { StoreImage } from '../../../../components/StoreImage';
import { useItemPicture } from '../../../../lib/itemPicture';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import type { PetTileData } from './petTiles';

/** One pet: a wide photo, its name under it, and its aisles as chips. */
export function PetTile({ tile }: Readonly<{ tile: PetTileData }>) {
  const { wide } = useItemPicture(tile);
  return (
    <Box component="article">
      <SmartLink to={tile.link} tabIndex={-1} aria-hidden underline="none" sx={{ display: 'block', borderRadius: { xs: `${T.radius.panel}px`, md: `${T.radius.card}px` }, overflow: 'hidden', bgcolor: T.brandTint }}>
        <StoreImage src={wide} alt="" width={628} height={420} />
      </SmartLink>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: '16px', pt: '18px' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h3" sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, lineHeight: 1.04 }}>
            <SmartLink to={tile.link} underline="hover">
              {tile.title}
            </SmartLink>
          </Typography>
          {tile.subtitle ? <Typography color="text.secondary">{tile.subtitle}</Typography> : null}
        </Box>
        {tile.aisles.length > 0 ? (
          <Stack component="nav" direction="row" aria-label={tile.title} sx={{ gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {tile.aisles.map((aisle) => (
              <ButtonBase
                key={aisle.id}
                component={RouterLink}
                to={aisle.link}
                sx={{ height: 44, px: { xs: '16px', md: '20px' }, borderRadius: T.radius.pill, bgcolor: T.brandTint, color: T.ink, fontWeight: 600, fontSize: '1rem' }}
              >
                {aisle.label}
              </ButtonBase>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  );
}
