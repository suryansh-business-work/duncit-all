import { Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  /** The person's own page on the network. */
  url: string;
  network: string;
  /** What is in the message box, to copy. */
  text: string;
}

/** The way to a first message a network takes from no one's API: the words copied, and the person's page opened to paste them into. */
export default function OpenInNetwork({ url, network, text }: Readonly<Props>) {
  const { t } = useTranslation();
  const open = async () => {
    const copied = await copyToClipboard(text.trim());
    notify(copied ? t('marketing.inbox.newMessageCopied', { vars: { network } }) : t('marketing.followers.copyFailed'), copied ? 'success' : 'error');
    globalThis.open(url, '_blank', 'noopener,noreferrer');
  };
  return (
    <Stack spacing={1} sx={{ mt: 1, alignItems: 'flex-start' }} data-testid="new-message-by-hand">
      <Typography variant="body2">{t('marketing.inbox.newMessageByHand', { vars: { network } })}</Typography>
      <DuncitButton size="small" variant="outlined" color="inherit" startIcon={<OpenInNewIcon />} onClick={open} disabled={text.trim() === ''} data-testid="new-message-open-in">
        {t('marketing.inbox.newMessageOpenIn', { vars: { network } })}
      </DuncitButton>
    </Stack>
  );
}
