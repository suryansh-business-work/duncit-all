import { ButtonBase, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { AIRY } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { useStudioCopy } from '../useStudioCopy';

/** The way on to the detailed dashboard, one whole card to tap. Native twin: studio/dashboard/DetailsRow. */
export default function DetailsRow({ onClick }: Readonly<{ onClick: () => void }>) {
  const { t } = useStudioCopy();
  const title = t('studioApp.dashboard.details');
  const open = t('studioApp.dashboard.open');
  return (
    <ButtonBase
      data-testid="studio-dashboard-full-open"
      aria-label={`${title}, ${open}`}
      onClick={onClick}
      sx={{ ...SURFACE_SX, borderRadius: AIRY.radius, width: '100%', minHeight: 68, px: 2, gap: 1, textAlign: 'left' }}
    >
      <Typography component="span" sx={{ flex: 1, fontSize: 16, fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography component="span" sx={{ fontSize: 14, fontWeight: 600, color: 'accent.main' }}>
        {open}
      </Typography>
      <ChevronRightIcon aria-hidden sx={{ color: 'accent.main' }} />
    </ButtonBase>
  );
}
