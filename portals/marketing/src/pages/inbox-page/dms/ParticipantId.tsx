import { Stack, Tooltip, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitIconButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

/** The person's Instagram- or Page-scoped ID — what New message takes to write to them — with a button to copy it. */
export default function ParticipantId({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const copy = () => {
    // copyToClipboard never rejects: it resolves false where the clipboard is refused.
    copyToClipboard(id).then((ok) => {
      if (ok) notify(t('marketing.inbox.dmIdCopied'), 'success');
      else notify(t('marketing.inbox.dmIdCopyFailed'), 'error');
    });
  };
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }} data-testid="dm-participant-id">
      <Typography variant="caption" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
        {t('marketing.inbox.dmParticipantId', { vars: { id } })}
      </Typography>
      <Tooltip title={t('marketing.inbox.dmCopyId')}>
        <DuncitIconButton size="small" aria-label={t('marketing.inbox.dmCopyId')} onClick={copy} data-testid="dm-copy-id">
          <ContentCopyIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
    </Stack>
  );
}
