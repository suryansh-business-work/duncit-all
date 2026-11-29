import { useState } from 'react';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

type CopyState = 'idle' | 'copied' | 'failed';

const LABEL_KEY: Record<CopyState, string> = {
  idle: 'marketing.mediaLibrary.copyLink',
  copied: 'marketing.mediaLibrary.copied',
  failed: 'marketing.mediaLibrary.copyFailed',
};

/** Copies the image's CDN link; it only says Copied when the copy landed. */
export default function CopyLinkButton({ url }: Readonly<{ url: string }>) {
  const { t } = useTranslation();
  const [state, setState] = useState<CopyState>('idle');

  const copy = async () => {
    setState((await copyToClipboard(url)) ? 'copied' : 'failed');
  };

  return (
    <DuncitButton
      variant="outlined"
      startIcon={<ContentCopyIcon />}
      onClick={() => fireAndForget(copy(), logs.portal.marketing, 'media-library', 'copyLink')}
      aria-live="polite"
      data-testid="media-copy-link"
    >
      {t(LABEL_KEY[state])}
    </DuncitButton>
  );
}
