import { Box, ButtonBase, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';

import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** The last circle of the list: a breed that is not on it. */
export function OtherCircle({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { t } = useStoreT();
  return (
    <ButtonBase onClick={onOpen} aria-haspopup="dialog" sx={{ display: 'block', width: '100%', textAlign: 'center', borderRadius: `${T.radius.card}px`, fontFamily: 'inherit', color: T.ink, '&:hover .breed-photo': { borderColor: T.ink } }}>
      <Box className="breed-photo" sx={{ aspectRatio: '1', borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: T.surface, border: 2, borderStyle: 'dashed', borderColor: T.inputBorder, transition: 'border-color 160ms ease' }}>
        <AddRoundedIcon sx={{ fontSize: '2.5rem' }} aria-hidden />
      </Box>
      <Typography component="span" sx={{ display: 'block', mt: '12px', fontWeight: 600, lineHeight: 1.25 }}>
        {t('ecommStore.breeds.other')}
      </Typography>
      <Typography component="span" sx={{ display: 'block', mt: '2px', color: T.muted, fontSize: '0.9375rem' }}>
        {t('ecommStore.breeds.otherHint')}
      </Typography>
    </ButtonBase>
  );
}
