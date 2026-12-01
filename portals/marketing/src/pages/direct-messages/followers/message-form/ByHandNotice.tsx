import { Alert, AlertTitle, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { REASON_LABEL } from '../copy';
import type { SocialFollower } from '../queries';

interface Props {
  follower: Pick<SocialFollower, 'reason' | 'profile_url'>;
  network: string;
  /** What is in the message box, to copy. */
  text: string;
}

/** Why this one goes by hand, and the two steps of it: copy the words, open the person's page. */
export default function ByHandNotice({ follower, network, text }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = async () => {
    const copied = await copyToClipboard(text.trim());
    notify(t(copied ? 'marketing.followers.copied' : 'marketing.followers.copyFailed'), copied ? 'success' : 'error');
  };
  return (
    <Alert severity="info" data-testid="follower-by-hand">
      <AlertTitle>{t('marketing.followers.byHandTitle')}</AlertTitle>
      <Stack spacing={1}>
        <Typography variant="body2">{t(REASON_LABEL[follower.reason])}</Typography>
        <Typography variant="body2">{t('marketing.followers.byHandBody', { vars: { network } })}</Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton size="small" startIcon={<ContentCopyIcon />} disabled={text.trim() === ''} onClick={copy} data-testid="follower-copy">
            {t('marketing.followers.copyWords')}
          </DuncitButton>
          {follower.profile_url && (
            <DuncitButton size="small" startIcon={<OpenInNewIcon />} component="a" href={follower.profile_url} target="_blank" rel="noopener noreferrer">
              {t('marketing.followers.openProfile')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </Alert>
  );
}
