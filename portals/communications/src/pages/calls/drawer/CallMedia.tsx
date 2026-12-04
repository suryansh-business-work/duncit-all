import { Box, Chip, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { CallLogRow } from '../queries';
import DrawerSection from './DrawerSection';

/**
 * The recording, and the AI's read of the call. The recording link is signed
 * and short-lived (Vobiz), so it is played from the row it came with.
 */
export default function CallMedia({ log }: Readonly<{ log: CallLogRow }>) {
  const { t } = useTranslation();
  const { summary } = log;
  return (
    <>
      <DrawerSection title={t('tech.calls.recording')}>
        {log.recording_url ? (
          <>
            {/* The transcript below is this recording's text alternative. */}
            <Box
              component="audio"
              controls
              preload="none"
              src={log.recording_url}
              aria-label={t('crm.call.playRecording')}
              sx={{ width: 1 }}
            >
              <track kind="captions" />
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('tech.calls.recordingExpires')}
            </Typography>
          </>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('tech.calls.noRecording')}
          </Typography>
        )}
      </DrawerSection>
      {summary.text ? (
        <DrawerSection title={t('tech.calls.summary')}>
          {summary.sentiment ? (
            <Box>
              <Chip size="small" variant="outlined" label={t(`crm.call.sentiment${summary.sentiment}`)} />
            </Box>
          ) : null}
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
            {summary.text}
          </Typography>
          {summary.outcome ? (
            <Typography variant="body2">
              <Box component="strong">{t('crm.call.outcome')}:</Box> {summary.outcome}
            </Typography>
          ) : null}
        </DrawerSection>
      ) : null}
    </>
  );
}
