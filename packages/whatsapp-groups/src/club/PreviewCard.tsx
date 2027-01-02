import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { parseApiError } from '@duncit/utils';
import { PanelBlock, PanelFrame } from './hub/PanelFrame';
import { CLUB_WHATSAPP_PREVIEW, SEND_CLUB_WHATSAPP_TEST } from './queries';

interface Props {
  clubId: string;
  /** False until the club has a group to post a test into. */
  canTest: boolean;
  /** The hub's Live preview page: no card round it, each message in its own bubble. */
  bare?: boolean;
}

const MESSAGE = { whiteSpace: 'pre-wrap', bgcolor: 'action.hover', borderRadius: 2, p: 2, fontFamily: 'inherit', m: 0 } as const;
const BUBBLE = { whiteSpace: 'pre-wrap', fontFamily: 'inherit', m: 0 } as const;

/** A message as it would be posted; on the hub page, which one it is sits under it. */
function Message({ bare, text, kind, testId }: Readonly<{ bare: boolean; text: string; kind: string; testId: string }>) {
  if (!bare) {
    return (
      <Box component="pre" sx={MESSAGE} data-testid={testId}>
        {text}
      </Box>
    );
  }
  return (
    <Box sx={{ mr: 4 }}>
      <PanelBlock bare>
        <Box component="pre" sx={BUBBLE} data-testid={testId}>
          {text}
        </Box>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 1 }}>
          {kind}
        </Typography>
      </PanelBlock>
    </Box>
  );
}

/** The announcement and the welcome as they would be posted now, and a test into the primary group. */
export default function PreviewCard({ clubId, canTest, bare = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(CLUB_WHATSAPP_PREVIEW, { variables: { clubId }, fetchPolicy: 'cache-and-network' });
  const [sendTest, { loading: sending }] = useMutation(SEND_CLUB_WHATSAPP_TEST);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const preview = data?.clubWhatsappPreview;

  const test = async () => {
    try {
      const answer = await sendTest({ variables: { clubId } });
      const row = answer.data?.sendClubWhatsappTest;
      setResult(row?.status === 'SENT' ? { ok: true, text: t('directory.clubs.whatsapp.testSent') } : { ok: false, text: t('directory.clubs.whatsapp.testFailed', { vars: { reason: row?.error ?? '' } }) });
    } catch (failure) {
      setResult({ ok: false, text: t('directory.clubs.whatsapp.testFailed', { vars: { reason: parseApiError(failure) } }) });
    }
  };

  return (
    <PanelFrame bare={bare} icon={<VisibilityIcon color="primary" />} title={t('directory.clubs.whatsapp.previewTitle')}>
      <Stack spacing={2}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('directory.clubs.whatsapp.previewHint')}
        </Typography>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!loading && preview && !preview.announcement && <Alert severity="info">{t('directory.clubs.whatsapp.noPod')}</Alert>}
        {preview?.banner_url && <Box component="img" src={preview.banner_url} alt="" sx={{ maxWidth: 320, borderRadius: `${radii.xs}px` }} />}
        {preview?.announcement && <Message bare={bare} text={preview.announcement} kind={t('directory.clubs.whatsapp.announcementTemplate')} testId="club-wa-preview-announcement" />}
        {preview && <Message bare={bare} text={preview.welcome} kind={t('directory.clubs.whatsapp.welcomeTemplate')} testId="club-wa-preview-welcome" />}
        {result && <Alert severity={result.ok ? 'success' : 'error'}>{result.text}</Alert>}
        <PinnedAction testId="club-wa-test-bar">
          <Box>
            <DuncitButton variant={bare ? 'contained' : 'outlined'} fullWidth={bare} startIcon={<SendIcon />} disabled={!canTest || sending} onClick={test} data-testid="club-wa-send-test">
              {t('directory.clubs.whatsapp.sendTest')}
            </DuncitButton>
          </Box>
        </PinnedAction>
      </Stack>
    </PanelFrame>
  );
}
