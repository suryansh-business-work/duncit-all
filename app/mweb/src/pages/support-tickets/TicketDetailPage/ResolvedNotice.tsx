import { Paper, Stack, Typography } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import { DuncitButton } from '@duncit/buttons';
import { SUPPORT_FLAGS } from '@duncit/utils';
import { useFeatureFlag } from '../../../hooks/useFeatureFlag';
import { useTranslation } from '../../../i18n/useTranslation';

interface Props {
  statusLabel: string;
  reopenable: boolean;
  reopenDeadline: string | null;
  reopening: boolean;
  formatDateTime: (iso: string) => string;
  onReopen: () => void;
}

/** Banner offering a reopen for a resolved/closed ticket within the window (B11). */
export default function ResolvedNotice({
  statusLabel,
  reopenable,
  reopenDeadline,
  reopening,
  formatDateTime,
  onReopen,
}: Readonly<Props>) {
  // Reopen switched off in Tech › Feature Flags: no button and no window note.
  const { t } = useTranslation();
  const reopenOn =useFeatureFlag(SUPPORT_FLAGS.TICKET_REOPEN, true);
  let windowNote: React.ReactNode;
  if (reopenable && reopenDeadline) {
    windowNote = (
      <Typography data-testid="ticket-reopen-until" variant="caption" sx={{
        color: "text.secondary"
      }}>
        You can reopen this until {formatDateTime(reopenDeadline)}
      </Typography>
    );
  } else {
    windowNote = (
      <Typography data-testid="ticket-reopen-expired" variant="caption" sx={{
        color: "text.secondary"
      }}>
        The reopen window has passed — raise a new ticket if you still need help.
      </Typography>
    );
  }

  return (
    <Paper data-testid="ticket-resolved-notice" sx={{ p: 1.5, borderRadius: '18px', bgcolor: 'action.hover' }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          justifyContent: "space-between"
        }}>
        <Stack sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            This ticket is {statusLabel}. Re-open it to continue.
          </Typography>
          {reopenOn ? windowNote : (
            <Typography data-testid="ticket-reopen-off" variant="caption" sx={{ color: 'text.secondary' }}>
              {t('mweb.support.featureOff')}
            </Typography>
          )}
        </Stack>
        {reopenOn && (
          <DuncitButton
            data-testid="ticket-reopen"
            variant="outlined"
            size="small"
            startIcon={<ReplayIcon />}
            disabled={!reopenable || reopening}
            onClick={onReopen}
            sx={{ borderRadius: 99, fontWeight: 600, flexShrink: 0 }}
          >
            Re-open
          </DuncitButton>
        )}
      </Stack>
    </Paper>
  );
}
