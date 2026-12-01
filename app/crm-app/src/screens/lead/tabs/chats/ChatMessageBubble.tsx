import { Text, XStack, YStack } from 'tamagui';
import { crmSafeHref } from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { RADII } from '@/constants/design';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { WaMediaPreview } from '@/screens/wa/WaMediaPreview';
import { LinkText } from '../parts/LinkText';
import { mapHref, previewKindOf, type ChatMessage } from './chatTypes';

interface Props {
  message: ChatMessage;
  /** Who the chat is with. */
  name: string;
}

/** One file: the picture or player when the address is a web one, with a link that opens it. */
function Attachment({
  file,
  alt,
}: Readonly<{ file: ChatMessage['attachments'][number]; alt: string }>) {
  const { t } = useTranslation();
  const src = crmSafeHref(file.url);
  const name = file.name || t('socialChats.attachment');
  if (!src) return <Text>{name}</Text>;
  const kind = previewKindOf(file.type);
  return (
    <YStack gap="$1">
      {kind ? <WaMediaPreview kind={kind} src={src} name={name} alt={alt} /> : null}
      <LinkText href={src} label={t('socialChats.openFile', { vars: { name } })} />
    </YStack>
  );
}

/** The files, words, place and tracked links of a message that still has them. */
function Content({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const alt =
    message.direction === 'OUT'
      ? t('socialChats.imageAltSent', { vars: { name } })
      : t('socialChats.imageAlt', { vars: { name } });
  const { location } = message;
  return (
    <>
      {message.attachments.map((file) => (
        <Attachment key={file.url} file={file} alt={alt} />
      ))}
      {message.text ? <Text selectable>{message.text}</Text> : null}
      {location ? (
        <LinkText
          href={mapHref(location.latitude, location.longitude)}
          label={t('socialChats.openLocation', {
            vars: { place: location.label || t('socialChats.location') },
          })}
        />
      ) : null}
      {message.links.map((link) => (
        <Text key={link.id} color="$muted" fontSize="$2">
          {t('socialChats.linkClicks', { count: link.clicks, vars: { link: link.url } })}
        </Text>
      ))}
    </>
  );
}

/** One message: the person's on the left, ours on the right, a deleted one as a line saying so. */
export function ChatMessageBubble({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const ours = message.direction === 'OUT';
  const when = displayDateTime(message.sent_at);
  return (
    <YStack
      aria-label={ours ? t('socialChats.fromUs') : t('socialChats.fromThem', { vars: { name } })}
      alignSelf={ours ? 'flex-end' : 'flex-start'}
      maxWidth="88%"
      minWidth="40%"
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={RADII.lg}
      backgroundColor={ours ? '$soft' : '$surface'}
      paddingHorizontal="$3"
      paddingVertical="$2"
      gap="$1.5"
      testID={`social-chat-message-${message.id}`}
    >
      {message.deleted_at ? (
        <Text color="$muted" fontStyle="italic">
          {t('socialChats.deleted')}
        </Text>
      ) : (
        <Content message={message} name={name} />
      )}
      <XStack gap="$2" flexWrap="wrap" alignItems="center">
        {when ? (
          <Text color="$muted" fontSize="$1">
            {when}
          </Text>
        ) : null}
        {message.sent_by_name ? (
          <Text color="$muted" fontSize="$1">
            {t('socialChats.sentBy', { vars: { name: message.sent_by_name } })}
          </Text>
        ) : null}
        {message.automated ? <ToneChip label={t('socialChats.automated')} tone="default" /> : null}
      </XStack>
      {message.status === 'FAILED' ? (
        <Text color="$danger" fontSize="$2">
          {t('socialChats.failed', { vars: { error: message.error } })}
        </Text>
      ) : null}
    </YStack>
  );
}
