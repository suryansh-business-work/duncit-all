import { lazy, Suspense, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { spacing, typography } from '@duncit/auth-tokens';
import ResponsiveDialog from '../ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';
import LiveEventDetail from './LiveEventDetail';
import LiveEventList from './LiveEventList';
import LiveSupportButton from './LiveSupportButton';
import LiveTicketBody from './LiveTicketBody';
import { ROLE_META, type LivePod, type LiveRole, type LiveRoleGroup } from './liveRoleGroups';

// The scanner brings the host's pod tools with it; only a host who taps their card loads them.
const HostScanner = lazy(() => import('./HostScanner'));

function SheetBody({ role, pod }: Readonly<{ role: LiveRole; pod: LivePod }>) {
  if (role === 'venue' || role === 'clubAdmin') return <LiveEventDetail role={role} pod={pod} />;
  return <LiveTicketBody pod={pod} />;
}

interface Props {
  group: LiveRoleGroup;
  onClose: () => void;
  /** Reads the counts again, after a scan. */
  reload: () => void;
}

/**
 * What a live card opens. One pod opens straight away; several are listed
 * first. The host's pod opens on the ticket scanner, everyone else's on a sheet.
 */
export default function LiveRoleSheets({ group, onClose, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const { role, pods } = group;
  const single = pods.length === 1;
  // Held by id from the start: a pod that ends must not be swapped for another under the reader.
  const [podId, setPodId] = useState(() => (single ? pods[0].pod_id : null));
  const pod = pods.find((item) => item.pod_id === podId);
  const label = t(ROLE_META[role].labelKey);

  if (pod && role === 'host') {
    return (
      <Suspense fallback={null}>
        <HostScanner
          pod={pod}
          onScanned={reload}
          onClose={() => {
            onClose();
            reload();
          }}
        />
      </Suspense>
    );
  }

  const title = (
    <Box>
      {pod && <Typography sx={{ fontSize: typography.size.min, fontWeight: 600, color: 'primary.main' }}>{label}</Typography>}
      <Typography component="span" sx={{ fontSize: typography.size.title, fontWeight: 700 }}>
        {pod ? pod.title : label}
      </Typography>
    </Box>
  );

  return (
    <ResponsiveDialog
      open
      onClose={onClose}
      testId="live-sheet"
      maxWidth="xs"
      title={title}
      actions={pod && role !== 'ticket' ? <LiveSupportButton pod={pod} label="mweb.liveRoles.raiseTicket" /> : undefined}
    >
      <Stack sx={{ gap: `${spacing.md}px` }}>
        {pod && !single && (
          <DuncitButton data-testid="live-back" startIcon={<ArrowBackIcon />} onClick={() => setPodId(null)} sx={{ alignSelf: 'flex-start', minHeight: 44 }}>
            {t('mweb.liveRoles.allEvents')}
          </DuncitButton>
        )}
        {pod ? <SheetBody role={role} pod={pod} /> : <LiveEventList role={role} pods={pods} onPick={setPodId} />}
      </Stack>
    </ResponsiveDialog>
  );
}
