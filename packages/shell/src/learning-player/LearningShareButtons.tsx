import { useState } from 'react';
import { ListItemIcon, ListItemText, Menu, MenuItem, Stack, useMediaQuery } from '@mui/material';
import ChatIcon from '@mui/icons-material/ForumOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LinkIcon from '@mui/icons-material/Link';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget } from '@duncit/logs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { whatsappShareUrl } from './learningFiles';

const SLACK_URL = 'https://app.slack.com/client';

export interface LearningShareButtonsProps {
  /** The full, permanent address that is shared and copied. */
  url: string;
  /** What is being shared: the message's text and the share sheet's title. */
  title: string;
  size?: 'small' | 'medium' | 'large';
  /** How often it has been shared: shown on the Share button when given. */
  count?: number;
  /** Told once the link has really left: shared, sent or copied. */
  onShared?: () => void;
}

/**
 * Share and Copy link, side by side. On a touch device Share opens the phone's
 * own share sheet; anywhere else it offers WhatsApp, Slack and copying.
 */
export default function LearningShareButtons({ url, title, size = 'small', count, onShared }: Readonly<LearningShareButtonsProps>) {
  const { t } = useTranslation();
  const touch = useMediaQuery('(pointer: coarse)');
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const copy = async (done: 'copied' | 'slackCopied'): Promise<boolean> => {
    setAnchor(null);
    if (!(await copyToClipboard(url))) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'copyLink', { message: 'clipboard unavailable' });
      notifyError(t('learning.share.copyFailed'));
      return false;
    }
    notifySuccess(t(`learning.share.${done}`));
    onShared?.();
    return true;
  };

  const whatsapp = () => {
    setAnchor(null);
    window.open(whatsappShareUrl(title, url), '_blank', 'noopener,noreferrer');
    onShared?.();
  };

  // Slack takes no link from a web page, so the link is copied and Slack opened to paste it.
  const slack = async () => {
    if (await copy('slackCopied')) window.open(SLACK_URL, '_blank', 'noopener,noreferrer');
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title, url });
      onShared?.();
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'nativeShare', { message: messageOf(error) });
      notifyError(t('learning.share.failed'));
    }
  };

  const run = (action: () => Promise<unknown>, event: string) => () => fireAndForget(action(), LEARNING_LOGGER, 'LearningShareButtons', event);
  const sheet = touch && typeof navigator.share === 'function';
  const choices = [
    { key: 'whatsapp', icon: <WhatsAppIcon fontSize="small" />, onClick: whatsapp },
    { key: 'slack', icon: <ChatIcon fontSize="small" />, onClick: run(slack, 'slack') },
    { key: 'copyLink', icon: <ContentCopyIcon fontSize="small" />, onClick: run(() => copy('copied'), 'menuCopy') },
  ];

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <DuncitButton
        size={size}
        variant="outlined"
        startIcon={<ShareIcon />}
        onClick={sheet ? run(nativeShare, 'nativeShare') : (event) => setAnchor(event.currentTarget)}
        aria-haspopup={sheet ? undefined : 'menu'}
        aria-expanded={sheet ? undefined : anchor !== null}
      >
        {t('learning.share.share')} {count}
      </DuncitButton>
      <DuncitButton size={size} variant="outlined" startIcon={<LinkIcon />} onClick={run(() => copy('copied'), 'copy')}>
        {t('learning.share.copyLink')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)} aria-label={t('learning.share.share')}>
        {choices.map((choice) => (
          <MenuItem key={choice.key} onClick={choice.onClick}>
            <ListItemIcon>{choice.icon}</ListItemIcon>
            <ListItemText>{t(`learning.share.${choice.key}`)}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </Stack>
  );
}
