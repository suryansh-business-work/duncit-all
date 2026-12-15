import { useId } from 'react';
import { Box, Divider, Drawer, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { CallLogRow } from '../queries';
import CallDetails from './CallDetails';
import CallEventTimeline from './CallEventTimeline';
import CallLiveStatus from './CallLiveStatus';
import CallMedia from './CallMedia';
import CallTranscript from './CallTranscript';
import VobizRecordSection from './VobizRecordSection';
import { useVobizCallRecord } from './useVobizCallRecord';

interface Props {
  /** The call to show, or null for a closed drawer. */
  log: CallLogRow | null;
  onClose: () => void;
  /** A refreshed copy of the call (its cost re-read from Vobiz). */
  onUpdated: (row: CallLogRow) => void;
}

interface BodyProps {
  log: CallLogRow;
  titleId: string;
  onClose: () => void;
  onUpdated: (row: CallLogRow) => void;
}

/** The open drawer's content: it reads the call's Vobiz record once and shares it. */
function CallDrawerBody({ log, titleId, onClose, onUpdated }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  const vobiz = useVobizCallRecord(log);
  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', p: 2, pb: 1 }}>
        <Typography variant="h6" component="h2" id={titleId} sx={{ flex: 1, minWidth: 0 }} noWrap>
          {t('tech.calls.drawerTitle', { vars: { name: log.contact_name || log.contact_value } })}
        </Typography>
        <CallLiveStatus uuid={vobiz.uuid} status={log.status} />
        <DuncitIconButton onClick={onClose} aria-label={t('tech.calls.close')}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
        <Stack spacing={3}>
          <CallDetails log={log} endedAt={vobiz.record?.ended_at} />
          {log.call_provider === 'VOBIZ' ? <VobizRecordSection logId={log.id} state={vobiz} onUpdated={onUpdated} /> : null}
          <CallMedia log={log} />
          <CallTranscript key={log.id} log={log} />
          <CallEventTimeline logId={log.id} />
        </Stack>
      </Box>
    </>
  );
}

/**
 * One call in full: the overview, Vobiz's own record with its cost and a live
 * status while the call is on, the recording, the AI summary, the transcript
 * as chat bubbles and the event timeline. Opened from All Calls and from a
 * Vobiz call record that belongs to a CRM call.
 */
export default function CallDrawer({ log, onClose, onUpdated }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Drawer
      anchor="right"
      open={log !== null}
      onClose={onClose}
      slotProps={{ paper: { 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: 640 }, maxWidth: '100%' } } }}
    >
      {log ? <CallDrawerBody key={log.id} log={log} titleId={titleId} onClose={onClose} onUpdated={onUpdated} /> : null}
    </Drawer>
  );
}
