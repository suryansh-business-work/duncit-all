import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { SectionCard } from '@duncit/ui';
import { CLUB_WHATSAPP_PREVIEW, SEND_CLUB_WHATSAPP_TEST } from './queries';

interface Props {
  clubId: string;
  /** False until the club has a group to post a test into. */
  canTest: boolean;
}

const MESSAGE = { whiteSpace: 'pre-wrap', bgcolor: 'action.hover', borderRadius: 2, p: 2, fontFamily: 'inherit', m: 0 } as const;

/** The announcement and the welcome as they would be posted now, and a test into the primary group. */
export default function PreviewCard({ clubId, canTest }: Readonly<Props>) {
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
    <SectionCard icon={<VisibilityIcon color="primary" />} title={t('directory.clubs.whatsapp.previewTitle')}>
      <Stack spacing={2}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('directory.clubs.whatsapp.previewHint')}
        </Typography>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!loading && preview && !preview.announcement && <Alert severity="info">{t('directory.clubs.whatsapp.noPod')}</Alert>}
        {preview?.banner_url && <Box component="img" src={preview.banner_url} alt="" sx={{ maxWidth: 320, borderRadius: `${radii.xs}px` }} />}
        {preview?.announcement && (
          <Box component="pre" sx={MESSAGE} data-testid="club-wa-preview-announcement">
            {preview.announcement}
          </Box>
        )}
        {preview && (
          <Box component="pre" sx={MESSAGE} data-testid="club-wa-preview-welcome">
            {preview.welcome}
          </Box>
        )}
        {result && <Alert severity={result.ok ? 'success' : 'error'}>{result.text}</Alert>}
        <Box>
          <DuncitButton variant="outlined" startIcon={<SendIcon />} disabled={!canTest || sending} onClick={test} data-testid="club-wa-send-test">
            {t('directory.clubs.whatsapp.sendTest')}
          </DuncitButton>
        </Box>
      </Stack>
    </SectionCard>
  );
}
