import { Box, Chip, Link, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import PlaceIcon from '@mui/icons-material/Place';
import { useTranslation } from '@duncit/app-settings';
import type { SocialMessage } from '../../inbox-page/dm.queries';

type Attachment = SocialMessage['attachments'][number];

/** A file in a bubble: a picture, video or sound where it is, anything else as a link. */
function AttachmentView({ attachment }: Readonly<{ attachment: Attachment }>) {
  const { t } = useTranslation();
  const label = attachment.name || t('marketing.inbox.dmAttachment', { vars: { type: attachment.type } });
  const fit = { maxWidth: '100%', borderRadius: 1, display: 'block' } as const;
  if (attachment.type === 'image' || attachment.type === 'sticker') return <Box component="img" src={attachment.url} alt={label} loading="lazy" sx={fit} />;
  // What a person filmed or recorded in a chat comes with no captions to show.
  if (attachment.type === 'video') {
    return (
      <Box component="video" src={attachment.url} controls preload="metadata" aria-label={label} sx={fit}>
        <track kind="captions" />
      </Box>
    );
  }
  if (attachment.type === 'audio') {
    return (
      <Box component="audio" src={attachment.url} controls preload="none" aria-label={label} sx={{ maxWidth: '100%' }}>
        <track kind="captions" />
      </Box>
    );
  }
  return (
    <Link href={attachment.url} target="_blank" rel="noopener noreferrer" color="inherit" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, overflowWrap: 'anywhere' }}>
      <AttachFileIcon fontSize="inherit" />
      {label}
    </Link>
  );
}

function PlaceView({ place }: Readonly<{ place: NonNullable<SocialMessage['location']> }>) {
  const { t } = useTranslation();
  const position = `${place.latitude},${place.longitude}`;
  return (
    <Link
      href={`https://www.google.com/maps/search/?api=1&query=${position}`}
      target="_blank"
      rel="noopener noreferrer"
      color="inherit"
      sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
      data-testid="chat-place"
    >
      <PlaceIcon fontSize="small" />
      {place.label || t('marketing.chats.placeAt', { vars: { position } })}
    </Link>
  );
}

/** What a message says: its words, its files, its place, and how often its tracked links were opened. */
export default function BubbleContent({ message }: Readonly<{ message: SocialMessage }>) {
  const { t } = useTranslation();
  if (message.deleted_at) {
    return (
      <Typography variant="body2" sx={{ fontStyle: 'italic' }} data-testid="chat-deleted">
        {t('marketing.chats.deletedMessage')}
      </Typography>
    );
  }
  const clicks = message.links.reduce((sum, link) => sum + link.clicks, 0);
  return (
    <Stack spacing={0.75}>
      {message.location ? (
        <PlaceView place={message.location} />
      ) : (
        message.text && (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {message.text}
          </Typography>
        )
      )}
      {message.attachments.map((attachment) => (
        <AttachmentView key={attachment.url} attachment={attachment} />
      ))}
      {message.links.length > 0 && (
        <Chip size="small" variant="outlined" label={t('marketing.chats.linkClicks', { count: clicks })} sx={{ alignSelf: 'flex-start', color: 'inherit' }} data-testid="chat-clicks" />
      )}
    </Stack>
  );
}
