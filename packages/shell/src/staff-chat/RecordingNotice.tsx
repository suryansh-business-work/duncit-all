import { Alert, AlertTitle, Stack } from '@mui/material';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import type { AskStage, useRecordingConsent } from './useRecordingConsent';

interface Props {
  consent: ReturnType<typeof useRecordingConsent>;
  peerName: string;
}

/** What the asking side is told. IDLE says nothing. */
const ASK_KEY: Partial<Record<AskStage, string>> = {
  WAITING: 'shell.chat.recordNotice.waiting',
  NO_ANSWER: 'shell.chat.recordNotice.noAnswer',
  REFUSED: 'shell.chat.recordNotice.refused',
};

/** The question before a recording, and the notice for as long as one runs. */
export default function RecordingNotice({ consent, peerName }: Readonly<Props>) {
  const { t } = useTranslation();
  const vars = { name: peerName };
  const askKey = ASK_KEY[consent.ask];

  return (
    <>
      {consent.asked && (
        <Alert severity="warning" icon={<FiberManualRecordIcon fontSize="small" />}>
          <AlertTitle>{t('shell.chat.recordNotice.askTitle', { vars })}</AlertTitle>
          {t('shell.chat.recordNotice.askBody')}
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <DuncitButton size="small" variant="contained" onClick={() => consent.reply(true)}>
              {t('shell.chat.recordNotice.allow')}
            </DuncitButton>
            <DuncitButton size="small" onClick={() => consent.reply(false)}>
              {t('shell.chat.recordNotice.decline')}
            </DuncitButton>
          </Stack>
        </Alert>
      )}

      {consent.peerRecording && (
        <Alert
          severity="error"
          icon={<FiberManualRecordIcon fontSize="small" />}
          action={
            <DuncitButton size="small" color="inherit" onClick={consent.stopPeer}>
              {t('shell.chat.recordNotice.stop')}
            </DuncitButton>
          }
        >
          {t('shell.chat.recordNotice.running', { vars })}
        </Alert>
      )}

      {askKey && (
        <Alert severity="info" role="status" onClose={consent.ask === 'WAITING' ? undefined : consent.dismiss}>
          {t(askKey, { vars })}
        </Alert>
      )}
    </>
  );
}
