import { Box, Link, Stack } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { useTranslation } from '@duncit/shell';
import type { SocialMessageAttachment } from '@duncit/gql-types';
import { crmSafeHref } from '@duncit/utils';
import { attachmentKindOf } from './socialChatLabels';

export type ChatFile = Pick<SocialMessageAttachment, 'type' | 'url' | 'name'>;

const MEDIA_SX = { maxWidth: '100%', maxHeight: 240, borderRadius: 1, display: 'block' } as const;

interface Props {
  file: ChatFile;
  /** What a screen reader is told a picture is. */
  imageAlt: string;
}

/** One file of a message: a picture, a player, or a link to open it. An address that is not a web one is never loaded. */
export default function ChatAttachment({ file, imageAlt }: Readonly<Props>) {
  const { t } = useTranslation();
  const href = crmSafeHref(file.url);
  const name = file.name || t('socialChats.attachment');
  if (!href) return <span>{name}</span>;
  const kind = attachmentKindOf(file.type);
  if (kind === 'image') return <Box component="img" src={href} alt={imageAlt} loading="lazy" sx={MEDIA_SX} />;
  // What a person filmed or recorded in a chat comes with no captions to show.
  if (kind === 'video') {
    return (
      <Box component="video" src={href} controls preload="metadata" aria-label={t('socialChats.videoLabel')} sx={MEDIA_SX}>
        <track kind="captions" />
      </Box>
    );
  }
  if (kind === 'audio') {
    return (
      <Box component="audio" src={href} controls preload="none" aria-label={t('socialChats.audioLabel')} sx={{ maxWidth: '100%' }}>
        <track kind="captions" />
      </Box>
    );
  }
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" variant="body2">
      <Stack component="span" direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <AttachFileIcon fontSize="inherit" aria-hidden />
        <span>{t('socialChats.openFile', { vars: { name } })}</span>
      </Stack>
    </Link>
  );
}
