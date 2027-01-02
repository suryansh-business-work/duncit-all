import { Fab } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from '@duncit/app-settings';

/** The floating "Post a gig" button, above mWeb's bottom menu and sliding with it. */
export default function GigPostFab({ onClick }: Readonly<{ onClick: () => void }>) {
  const { t } = useTranslation();
  return (
    <Fab
      data-testid="gig-post"
      variant="extended"
      color="primary"
      onClick={onClick}
      sx={{
        position: 'fixed',
        bottom: 'calc(var(--duncit-bottom-nav-overlay-offset, 0px) + 16px)',
        right: 20,
        zIndex: 5,
        gap: 1,
        textTransform: 'none',
        fontWeight: 700,
        transform: 'translateY(var(--duncit-bottom-nav-shift, 0px))',
        transition: (theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
      }}
    >
      <AddIcon fontSize="small" />
      {t('gigJobs.board.postGig')}
    </Fab>
  );
}
