import { Alert, Stack, TextField } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { LiveDashboardLink } from '../documents';

interface Props {
  link: Pick<LiveDashboardLink, 'url' | 'short_url'>;
  onCopy: (text: string) => void;
}

/** The new link: its short form to share, and the full one it points to. */
export default function LinkResult({ link, onCopy }: Readonly<Props>) {
  const { t } = useTranslation();
  const row = (id: string, label: string, value: string, copyLabel: string) => (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
      <TextField label={label} value={value} fullWidth size="small" slotProps={{ input: { readOnly: true }, htmlInput: { 'data-testid': `live-link-${id}` } }} />
      <DuncitButton variant="outlined" startIcon={<ContentCopyIcon fontSize="small" />} onClick={() => onCopy(value)} sx={{ flexShrink: 0 }} data-testid={`live-link-copy-${id}`}>
        {copyLabel}
      </DuncitButton>
    </Stack>
  );

  return (
    <Stack spacing={2} data-testid="live-link-result">
      <Alert severity="success">{t('admin.liveUsers.share.ready')}</Alert>
      {link.short_url ? row('short', t('admin.liveUsers.share.shortLink'), link.short_url, t('admin.liveUsers.share.copyShort')) : <Alert severity="info">{t('admin.liveUsers.share.noShort')}</Alert>}
      {row('full', t('admin.liveUsers.share.fullLink'), link.url, t('admin.liveUsers.share.copyFull'))}
    </Stack>
  );
}
