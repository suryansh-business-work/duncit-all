import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { BASIS_COPY, languageLabel, type SocialReplyLanguage, type SocialReplyOptions } from '../reply-options-form';

interface Props {
  /** Null goes by Direct Messages › Automation. */
  options: SocialReplyOptions | null;
  detected: SocialReplyLanguage | null;
  /** Null for somebody who may not switch it on. */
  onChange: (() => void) | null;
}

/** What the AI answers this chat by, in which language, and the way to change it. */
export default function AutoReplyOptions({ options, detected, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const says = options
    ? t('marketing.replyOptions.current', { vars: { basis: t(BASIS_COPY[options.basis].label), language: languageLabel(t, options.language, detected) } })
    : t('marketing.replyOptions.currentDefault');
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="chat-auto-reply-options">
      <Typography variant="caption" color="text.secondary">
        {says}
      </Typography>
      {onChange && (
        <DuncitButton size="small" onClick={onChange} data-testid="chat-auto-reply-change">
          {t('marketing.replyOptions.change')}
        </DuncitButton>
      )}
    </Stack>
  );
}
