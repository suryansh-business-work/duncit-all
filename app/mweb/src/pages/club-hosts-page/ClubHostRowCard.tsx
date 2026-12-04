import { Box, ButtonBase, Chip, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { ContactChips } from '@duncit/pod-details';
import { HostIdentity, HostScoreBar, hostLastPodLabel, hostMonthProgress, type ClubHostRow } from '@duncit/club-hosts';
import FactLine from '../../components/club-admin/FactLine';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  host: ClubHostRow;
  onOpen: (host: ClubHostRow) => void;
}

/**
 * One host of the club as a row of the list card — the Partners console's
 * hosts table row on the phone: who they are, how to reach them, their last
 * pod, this month, the score and the engagement status. An inactive host is
 * tinted yellow like the console's row. The row opens the host's page; the
 * contact chips dial on their own.
 */
export default function ClubHostRowCard({ host, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid={`club-host-row-${host.user_id}`}
      sx={(theme) => ({
        px: 2,
        py: 1.5,
        bgcolor: host.is_inactive ? alpha(theme.palette.warning.main, 0.1) : undefined,
      })}
    >
      <Stack spacing={1}>
        <ButtonBase
          data-testid={`club-host-row-${host.user_id}-open`}
          onClick={() => onOpen(host)}
          sx={{ justifyContent: 'space-between', textAlign: 'left', borderRadius: 1, gap: 1 }}
        >
          <HostIdentity host={host} />
          <Chip size="small" variant="outlined" label={host.engagement_status_label} />
        </ButtonBase>
        <ContactChips contact={host} testId={`club-host-contact-${host.user_id}`} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('clubAdmin.hosts.lastPodLine', { vars: { date: hostLastPodLabel(host.last_pod_at, t) } })}
        </Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.25 }}>
          <FactLine value={hostMonthProgress(host, t)} label={t('clubAdmin.hosts.colThisMonth')} />
          <FactLine value={String(host.upcoming_count)} label={t('clubAdmin.hosts.colUpcoming')} />
        </Stack>
        <Stack spacing={0.25}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('clubAdmin.hosts.colScore')}
          </Typography>
          <HostScoreBar score={host.score} />
        </Stack>
      </Stack>
    </Box>
  );
}
