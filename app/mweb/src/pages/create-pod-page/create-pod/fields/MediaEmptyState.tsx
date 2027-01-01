import { Box, Stack, Typography } from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../../../i18n/useTranslation';

interface Props {
  /** Draw one full-width button with this label instead of the drop zone. */
  buttonLabel?: string;
  error: boolean;
  onOpen: () => void;
}

/** What a media field shows before anything is in it. */
export default function MediaEmptyState({ buttonLabel, error, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();

  if (buttonLabel) {
    return (
      <Stack spacing={0.75}>
        <DuncitButton
          data-testid="media-upload-add"
          variant="contained"
          size="large"
          fullWidth
          startIcon={<AddPhotoAlternateOutlinedIcon />}
          onClick={onOpen}
        >
          {buttonLabel}
        </DuncitButton>
        <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
          {t('mweb.createPod.uploadImageHint')}
        </Typography>
      </Stack>
    );
  }

  return (
    <Box
      data-testid="media-upload-add"
      role="button"
      tabIndex={0}
      aria-label={t('mweb.createPod.uploadImage')}
      onClick={onOpen}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      sx={{
        mt: 1,
        cursor: 'pointer',
        borderRadius: '16px',
        border: '2px dashed',
        borderColor: error ? 'error.main' : 'divider',
        bgcolor: 'action.hover',
        px: 2,
        py: 4,
        display: 'grid',
        placeItems: 'center',
        gap: 1,
        textAlign: 'center',
        transition: 'border-color 160ms ease',
        '&:hover': { borderColor: 'primary.main' },
      }}
    >
      <Box
        sx={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'background.paper',
        }}
      >
        <AddPhotoAlternateOutlinedIcon color="primary" />
      </Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
        {t('mweb.createPod.uploadImage')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('mweb.createPod.uploadImageHint')}
      </Typography>
    </Box>
  );
}
