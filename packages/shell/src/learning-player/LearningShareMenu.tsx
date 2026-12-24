import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { ListItemIcon, ListItemText, Menu, MenuItem, Snackbar } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import IosShareIcon from '@mui/icons-material/IosShare';
import MoreTimeIcon from '@mui/icons-material/MoreTime';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { learningShareUrl, whatsappShareUrl } from './learningFiles';
import { RECORD_LEARNING_SHARE, type RecordLearningShareData } from './queries';

export interface LearningShareMenuProps {
  tutorialId: string;
  title: string;
  /** The video's own address. Left out, it is this page's address without its query. */
  url?: string;
  /** Where the video is now, in seconds: adds "Copy link at 1:23". */
  getPosition?: () => number;
  /** The playlist's slug, carried in the link as `?list=`. */
  listSlug?: string;
}

const pageAddress = () => `${globalThis.location.origin}${globalThis.location.pathname}`;
const canShareNatively = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/**
 * Share: copy the link (or the link at the second the viewer is at), send it
 * on WhatsApp, or hand it to the phone's own share sheet. Each share is told
 * to the server, which counts it once a day per person.
 */
export default function LearningShareMenu({ tutorialId, title, url, getPosition, listSlug }: Readonly<LearningShareMenuProps>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [record] = useMutation<RecordLearningShareData>(RECORD_LEARNING_SHARE);
  const at = Math.floor(getPosition?.() ?? 0);
  const linkTo = (start: number | null) => learningShareUrl(url ?? pageAddress(), { t: start, list: listSlug });
  const counted = () => fireAndForget(record({ variables: { tutorial_id: tutorialId } }), LEARNING_LOGGER, LEARNING_LOG_PAGE, 'recordShare');

  const copy = async (link: string) => {
    setAnchor(null);
    try {
      await navigator.clipboard.writeText(link);
      setNote(t('learning.player.share.copied'));
      counted();
    } catch (error) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'copyLink', { message: messageOf(error) });
      setNote(t('learning.player.share.copyFailed'));
    }
  };

  const whatsapp = () => {
    setAnchor(null);
    window.open(whatsappShareUrl(title, linkTo(null)), '_blank', 'noopener,noreferrer');
    counted();
  };

  const nativeShare = async () => {
    setAnchor(null);
    try {
      await navigator.share({ title, url: linkTo(null) });
      counted();
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'nativeShare', { message: messageOf(error) });
      setNote(t('learning.player.share.failed'));
    }
  };

  return (
    <>
      <DuncitButton size="small" variant="outlined" startIcon={<ShareIcon />} onClick={(event) => setAnchor(event.currentTarget)} aria-haspopup="menu" aria-expanded={anchor !== null}>
        {t('learning.player.share.title')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)} aria-label={t('learning.player.share.title')}>
        <MenuItem onClick={() => fireAndForget(copy(linkTo(null)), LEARNING_LOGGER, 'LearningShareMenu', 'copy')}>
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('learning.player.share.copy')}</ListItemText>
        </MenuItem>
        {at >= 1 && (
          <MenuItem onClick={() => fireAndForget(copy(linkTo(at)), LEARNING_LOGGER, 'LearningShareMenu', 'copyAt')}>
            <ListItemIcon>
              <MoreTimeIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('learning.player.share.copyAt', { vars: { time: formatTutorialDuration(at) } })}</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={whatsapp}>
          <ListItemIcon>
            <WhatsAppIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('learning.player.share.whatsapp')}</ListItemText>
        </MenuItem>
        {canShareNatively() && (
          <MenuItem onClick={() => fireAndForget(nativeShare(), LEARNING_LOGGER, 'LearningShareMenu', 'nativeShare')}>
            <ListItemIcon>
              <IosShareIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('learning.player.share.more')}</ListItemText>
          </MenuItem>
        )}
      </Menu>
      <Snackbar open={note !== null} autoHideDuration={3500} onClose={() => setNote(null)} message={note} />
    </>
  );
}
