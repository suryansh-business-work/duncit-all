import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Link, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import VisibilityIcon from '@mui/icons-material/Visibility';
import type { QueryWaMessageMediaArgs, WaMessageMedia as WaMedia } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { downloadBase64File, waKindKey } from '@duncit/utils';
import { useWaAction } from '../useWaAction';
import { WA_MESSAGE_MEDIA, type WaChatMessage } from '../waOps.gql';
import MediaPreview from '../WaMediaField/MediaPreview';

interface Props {
  message: WaChatMessage;
  /** Whose file it is, for the picture's alternative text. */
  name: string;
}

/** The preview kind of a received file, by its type alone: WhatsApp sends more types than it takes. */
function kindOfMime(mime: string): string {
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  return mime.startsWith('audio/') ? 'AUDIO' : 'DOCUMENT';
}

/** A file we sent: it has a public link, so it shows straight away. */
function SentMedia({ message, name, url }: Readonly<Props & { url: string }>) {
  const { t } = useTranslation();
  const file = message.file_name || t(waKindKey(message.kind));
  const sentTo = t('crmWaGen.chat.mediaAltSent', { vars: { name } });
  return (
    <Stack spacing={0.5}>
      <MediaPreview kind={message.kind} src={url} name={file} alt={message.kind === 'IMAGE' ? sentTo : file} />
      <Link href={url} target="_blank" rel="noopener noreferrer" variant="caption">
        {t('crmWaGen.chat.open', { vars: { kind: t(waKindKey(message.kind)) } })}
      </Link>
    </Stack>
  );
}

/** A file the gateway holds: read on request, because it can be large and may be gone. */
function GatewayMedia({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { run, saving, error } = useWaAction('WaConversation');
  const [media, setMedia] = useState<WaMedia | null | undefined>(undefined);

  const open = () =>
    run('media', async () => {
      const { data } = await client.query<{ waMessageMedia: WaMedia | null }, QueryWaMessageMediaArgs>({
        query: WA_MESSAGE_MEDIA,
        variables: { id: message.id },
        fetchPolicy: 'no-cache',
      });
      setMedia(data?.waMessageMedia ?? null);
    });

  if (media === null) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('crmWaGen.chat.mediaGone')}
      </Typography>
    );
  }
  if (media) {
    const file = message.file_name || t(waKindKey(message.kind));
    const kind = kindOfMime(media.mime_type);
    const sentBy = t('crmWaGen.chat.mediaAlt', { vars: { name } });
    return (
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <MediaPreview kind={kind} src={`data:${media.mime_type};base64,${media.base64}`} name={file} alt={kind === 'IMAGE' ? sentBy : file} />
        <DuncitButton size="small" startIcon={<DownloadIcon />} onClick={() => downloadBase64File(media.base64, message.file_name || `whatsapp-${message.id}`, media.mime_type)}>
          {t('crmWaGen.chat.download')}
        </DuncitButton>
      </Stack>
    );
  }
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <DuncitButton size="small" variant="outlined" startIcon={<VisibilityIcon />} loading={saving} onClick={() => fireAndForget(open(), logs.portal.crm, 'WaConversation', 'openMedia')}>
        {t('crmWaGen.chat.open', { vars: { kind: t(waKindKey(message.kind)) } })}
      </DuncitButton>
      {error ? (
        <Typography variant="caption" color="error" role="alert">
          {error}
        </Typography>
      ) : null}
    </Stack>
  );
}

/** The file of a message, if it has one. */
export default function MessageMedia({ message, name }: Readonly<Props>) {
  if (message.media_url) return <SentMedia message={message} name={name} url={message.media_url} />;
  return message.has_media ? <GatewayMedia message={message} name={name} /> : null;
}
