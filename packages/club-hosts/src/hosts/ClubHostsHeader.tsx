import { Link as RouterLink } from 'react-router';
import { Skeleton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** The club's name, once the summary has loaded. */
  clubName?: string;
  /** Where "Back to clubs" goes — each surface's own clubs list. */
  backTo: string;
}

/** The hosts page heading: eyebrow, the club's name, what the page is for, and the way back to the clubs. */
export default function ClubHostsHeader({ clubName, backTo }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
    >
      <Stack spacing={0.25}>
        <Typography variant="overline" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.hosts.eyebrow')}
        </Typography>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 950 }} data-testid="club-hosts-title">
          {clubName ?? <Skeleton width={180} />}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.hosts.subtitle')}
        </Typography>
      </Stack>
      <DuncitButton
        variant="outlined"
        component={RouterLink}
        to={backTo}
        startIcon={<ArrowBackIcon />}
        data-testid="club-hosts-back"
      >
        {t('clubAdmin.hosts.backToClubs')}
      </DuncitButton>
    </Stack>
  );
}
