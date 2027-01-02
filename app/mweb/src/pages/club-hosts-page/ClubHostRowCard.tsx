import { ButtonBase, Card, Chip, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { ContactChips } from '@duncit/pod-details';
import { HostIdentity, HostScoreBar, hostLastPodLabel, hostMonthProgress, type ClubHostRow } from '@duncit/club-hosts';
import StatStrip from '../../components/club-admin/StatStrip';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  host: ClubHostRow;
  onOpen: (host: ClubHostRow) => void;
}

/**
 * One host of the club as its own card — the Partners console's hosts table row
 * on the phone: who they are, how to reach them, their last pod, this month,
 * the score and the engagement status. An inactive host's card is edged
 * yellow. The name row opens the host's page; the contact chips dial on their own.
 */
export default function ClubHostRowCard({ host, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card data-testid={`club-host-row-${host.user_id}`} sx={{ px: 2, py: 1.5, borderColor: host.is_inactive ? 'warning.main' : undefined }}>
      <Stack spacing={1}>
        <ButtonBase
          data-testid={`club-host-row-${host.user_id}-open`}
          onClick={() => onOpen(host)}
          sx={{ justifyContent: 'space-between', textAlign: 'left', borderRadius: 1, gap: 1 }}
        >
          <HostIdentity host={host} />
          <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
        </ButtonBase>
        <ContactChips contact={host} testId={`club-host-contact-${host.user_id}`} />
        <StatStrip
          stats={[
            { testId: `club-host-row-${host.user_id}-last-pod`, label: t('clubAdmin.hosts.colLastPod'), value: hostLastPodLabel(host.last_pod_at, t) },
            { testId: `club-host-row-${host.user_id}-month`, label: t('clubAdmin.hosts.colThisMonth'), value: hostMonthProgress(host, t) },
            { testId: `club-host-row-${host.user_id}-upcoming`, label: t('clubAdmin.hosts.colUpcoming'), value: String(host.upcoming_count) },
          ]}
        />
        <Stack spacing={0.25}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('clubAdmin.hosts.colScore')}
          </Typography>
          <HostScoreBar score={host.score} />
        </Stack>
        <Chip size="small" variant="outlined" label={host.engagement_status_label} sx={{ alignSelf: 'flex-start' }} />
      </Stack>
    </Card>
  );
}
