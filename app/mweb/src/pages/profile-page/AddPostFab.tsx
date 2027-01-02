import { Box, Fab } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from '../../i18n/useTranslation';

/** The floating "Add post" button over a profile's posts. It sticks inside the
 * posts panel, so it can never sit over the tabs above it. Native twin:
 * components/profile/AddPostFab. */
export default function AddPostFab({ onClick }: Readonly<{ onClick: () => void }>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="profile-add-post-dock"
      sx={{
        position: 'sticky',
        bottom: (theme) => theme.spacing(3),
        display: 'flex',
        justifyContent: 'flex-end',
        pr: 0.5,
        mt: 2,
        zIndex: 3,
        // The empty part of the dock must not eat taps on the posts beside it.
        pointerEvents: 'none',
      }}
    >
      <Fab
        data-testid="profile-add-post"
        variant="extended"
        color="primary"
        onClick={onClick}
        sx={{
          pointerEvents: 'auto',
          gap: 1,
          textTransform: 'none',
          fontWeight: 700,
          px: 2.5,
        }}
      >
        <AddIcon fontSize="small" />
        {t('mweb.profile.addPost')}
      </Fab>
    </Box>
  );
}
