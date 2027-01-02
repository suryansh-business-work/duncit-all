import { Box, CircularProgress, ImageListItem, ImageListItemBar, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from './i18n/useTranslation';
import { activateOnKey } from './activateOnKey';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

interface Props {
  photo: any;
  importing: boolean;
  /** Already in the tray — shown ticked so the grid says what was chosen. */
  picked?: boolean;
  anyImporting: boolean;
  onPick: (photo: any) => void;
}

export default function PexelsPhotoCard({
  photo,
  importing,
  picked,
  anyImporting,
  onPick,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const pick = () => {
    if (!anyImporting) onPick(photo);
  };
  return (
    // An option of the tab's listbox, so the keyboard can reach and pick it and
    // a screen reader hears whether it is already in the tray.
    <ImageListItem
      role="option"
      aria-selected={Boolean(picked)}
      aria-disabled={anyImporting}
      tabIndex={0}
      data-testid="media-pexels-photo"
      sx={{
        cursor: 'pointer',
        borderRadius: `${radii.xs}px`,
        overflow: 'hidden',
        opacity: anyImporting && !importing ? 0.5 : 1,
        position: 'relative',
        outline: picked ? '3px solid' : 'none',
        outlineColor: 'primary.main',
        outlineOffset: '-3px',
        '&:hover img': { transform: 'scale(1.04)' },
        '&:focus-visible': { outline: '3px solid', outlineColor: 'text.primary' },
      }}
      onClick={pick}
      onKeyDown={activateOnKey(pick)}
    >
      <img
        src={photo.src_medium}
        alt={photo.alt || photo.photographer}
        loading="lazy"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transition: 'transform .2s ease',
          background: photo.avg_color || '#eee',
        }}
      />
      {picked && (
        <CheckCircleIcon
          color="primary"
          sx={{
            position: 'absolute',
            right: 6,
            top: 6,
            fontSize: 22,
            bgcolor: (theme) => theme.palette.common.white,
            borderRadius: '50%',
          }}
        />
      )}
      <ImageListItemBar
        title={photo.photographer}
        subtitle={t('media.pexels.credit')}
        sx={{ background: (theme) => `linear-gradient(${alpha(theme.palette.common.black, 0.6)}, transparent)` }}
      />
      {importing && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: (theme) => alpha(theme.palette.common.black, 0.5),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: (theme) => theme.palette.common.white,
            flexDirection: 'column',
            gap: 1,
          }}
        >
          <CircularProgress size={28} sx={{ color: (theme) => theme.palette.common.white }} />
          <Typography variant="caption">{t('media.pexels.importing')}</Typography>
        </Box>
      )}
    </ImageListItem>
  );
}
