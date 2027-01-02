import { Fab } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from '../../i18n/useTranslation';

/** The floating "Add post" button over a profile's posts. Native twin:
 * components/profile/AddPostFab. */
export default function AddPostFab({ onClick }: Readonly<{ onClick: () => void }>) {
  const { t } = useTranslation();
  return (
    <Fab
      data-testid="profile-add-post"
      variant="extended"
      color="primary"
      onClick={onClick}
      sx={{
        position: 'fixed',
        bottom: 'calc(var(--duncit-bottom-nav-overlay-offset, 88px) + 16px)',
        right: 20,
        zIndex: 5,
        gap: 1,
        textTransform: 'none',
        fontWeight: 700,
        // Slides with the bottom menu as the page is scrolled.
        transform: 'translateY(var(--duncit-bottom-nav-shift, 0px))',
        transition: (theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
      }}
    >
      <AddIcon fontSize="small" />
      {t('mweb.profile.addPost')}
    </Fab>
  );
}
