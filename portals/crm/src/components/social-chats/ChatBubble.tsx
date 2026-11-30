import { Box, Chip, Link, Paper, Stack, Typography } from '@mui/material';
import PlaceIcon from '@mui/icons-material/Place';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { SocialChatLocation, SocialMessage } from '@duncit/gql-types';
import ChatAttachment from './ChatAttachment';
import { mapHref } from './socialChatLabels';

export type ChatMessage = Pick<
  SocialMessage,
  'id' | 'direction' | 'text' | 'attachments' | 'location' | 'links' | 'sent_at' | 'status' | 'error' | 'sent_by_name' | 'automated' | 'deleted_at'
>;

interface Props {
  message: ChatMessage;
  /** Who the chat is with. */
  name: string;
}

function Place({ place }: Readonly<{ place: SocialChatLocation }>) {
  const { t } = useTranslation();
  const label = place.label || t('socialChats.location');
  return (
    <Link href={mapHref(place.latitude, place.longitude)} target="_blank" rel="noopener noreferrer" variant="body2">
      <Stack component="span" direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <PlaceIcon fontSize="inherit" aria-hidden />
        <span>{t('socialChats.openLocation', { vars: { place: label } })}</span>
      </Stack>
    </Link>
  );
}

/** The files, words, place and tracked links of a message that still has them. */
function Content({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const imageAlt = message.direction === 'OUT' ? t('socialChats.imageAltSent', { vars: { name } }) : t('socialChats.imageAlt', { vars: { name } });
  return (
    <>
      {message.attachments.map((file) => (
        <ChatAttachment key={file.url} file={file} imageAlt={imageAlt} />
      ))}
      {message.text && (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {message.text}
        </Typography>
      )}
      {message.location && <Place place={message.location} />}
      {message.links.map((link) => (
        <Typography key={link.id} variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>
          {t('socialChats.linkClicks', { count: link.clicks, vars: { link: link.url } })}
        </Typography>
      ))}
    </>
  );
}

/** One message: the person's on the left, ours on the right, a deleted one as a line saying so. */
export default function ChatBubble({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const ours = message.direction === 'OUT';
  return (
    <Box
      component="article"
      aria-label={ours ? t('socialChats.fromUs') : t('socialChats.fromThem', { vars: { name } })}
      sx={{ alignSelf: ours ? 'flex-end' : 'flex-start', maxWidth: { xs: '92%', sm: '75%' } }}
      data-testid={`social-chat-message-${message.id}`}
    >
      <Paper variant="outlined" sx={{ px: 1.5, py: 1, borderRadius: 2, bgcolor: ours ? 'action.selected' : 'background.paper' }}>
        <Stack spacing={0.75}>
          {message.deleted_at ? (
            <Typography variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>
              {t('socialChats.deleted')}
            </Typography>
          ) : (
            <Content message={message} name={name} />
          )}
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', typography: 'caption', color: 'text.secondary' }}>
            {message.sent_at && <span>{formatDateTime(message.sent_at)}</span>}
            {message.sent_by_name && <span>{t('socialChats.sentBy', { vars: { name: message.sent_by_name } })}</span>}
            {message.automated && <Chip size="small" variant="outlined" label={t('socialChats.automated')} />}
          </Stack>
          {message.status === 'FAILED' && (
            <Typography variant="caption" color="error">
              {t('socialChats.failed', { vars: { error: message.error } })}
            </Typography>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
