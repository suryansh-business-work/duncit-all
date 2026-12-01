import { useState } from 'react';
import { Linking } from 'react-native';
import { Text, YStack } from 'tamagui';
import { waKindKey } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import type { WaMessage } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppWaMessageMediaDocument } from '@/graphql/waOps';
import { useTranslation } from '@/hooks/useTranslation';
import { shareBase64File } from '@/services/files';
import { gqlRequest } from '@/services/graphql.client';
import { WaMediaPreview } from '../WaMediaPreview';

const SCOPE = 'crm-app/WaChat';
const MAX_EXTENSION = 4;

interface Props {
  message: WaMessage;
  /** Whose file it is, for the picture's alternative text. */
  name: string;
}

/** The preview kind of a received file, by its type alone: WhatsApp sends more types than it takes. */
export function kindOfMime(mime: string): string {
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  return mime.startsWith('audio/') ? 'AUDIO' : 'DOCUMENT';
}

/** The extension a type is known by, e.g. ".pdf"; nothing for a long or unknown one. */
export function extensionOf(mime: string): string {
  const subtype = mime.slice(mime.indexOf('/') + 1).split(';', 1)[0] ?? '';
  return subtype && subtype.length <= MAX_EXTENSION ? `.${subtype}` : '';
}

/** A file we sent: it has a public link, so it shows straight away. */
function SentMedia({ message, name, url }: Readonly<Props & { url: string }>) {
  const { t } = useTranslation();
  const kind = t(waKindKey(message.kind));
  const file = message.file_name || kind;
  const sentTo = t('crmWaGen.chat.mediaAltSent', { vars: { name } });
  return (
    <YStack gap="$1">
      <WaMediaPreview
        kind={message.kind}
        src={url}
        name={file}
        alt={message.kind === 'IMAGE' ? sentTo : file}
      />
      <DuncitButton
        label={t('crmWaGen.chat.open', { vars: { kind } })}
        onPress={() => fireAndForget(Linking.openURL(url), logs.crmApp, SCOPE, 'openFile')}
        variant="ghost"
        size="sm"
        testID={`wa-media-open-${message.id}`}
      />
    </YStack>
  );
}

/** A file the gateway holds: read on request, because it can be large and may be gone. */
function GatewayMedia({ message, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaChat');
  const [media, setMedia] = useState<{ mime_type: string; base64: string } | null | undefined>();
  const kind = t(waKindKey(message.kind));
  const open = () =>
    run('media', async () => {
      const { waMessageMedia } = await gqlRequest(CrmAppWaMessageMediaDocument, { id: message.id });
      setMedia(waMessageMedia ?? null);
    });
  // The share sheet saves the file or opens it in an app that can read it.
  const download = (file: NonNullable<typeof media>) =>
    run('download', async () => {
      const name = message.file_name || `whatsapp-${message.id}${extensionOf(file.mime_type)}`;
      if (!(await shareBase64File(file.base64, name, file.mime_type)))
        throw new Error(t('crmApp.listTools.cannotShare'));
    });
  const problem = error ? (
    <Text color="$danger" fontSize="$2" role="alert">
      {error}
    </Text>
  ) : null;

  if (media === null) return <Text color="$muted">{t('crmWaGen.chat.mediaGone')}</Text>;
  if (media) {
    const shown = kindOfMime(media.mime_type);
    const file = message.file_name || kind;
    const sentBy = t('crmWaGen.chat.mediaAlt', { vars: { name } });
    return (
      <YStack gap="$1">
        <WaMediaPreview
          kind={shown}
          src={`data:${media.mime_type};base64,${media.base64}`}
          name={file}
          alt={shown === 'IMAGE' ? sentBy : file}
        />
        <DuncitButton
          label={t('crmWaGen.chat.download')}
          onPress={() => fireAndForget(download(media), logs.crmApp, SCOPE, 'download')}
          variant="ghost"
          size="sm"
          loading={busy !== null}
          testID={`wa-media-download-${message.id}`}
        />
        {problem}
      </YStack>
    );
  }
  return (
    <YStack gap="$1" alignItems="flex-start">
      <DuncitButton
        label={t('crmWaGen.chat.open', { vars: { kind } })}
        onPress={() => fireAndForget(open(), logs.crmApp, SCOPE, 'openMedia')}
        variant="outline"
        size="sm"
        loading={busy !== null}
        testID={`wa-media-open-${message.id}`}
      />
      {problem}
    </YStack>
  );
}

/** The file of a message, if it has one. */
export function WaBubbleMedia({ message, name }: Readonly<Props>) {
  if (message.media_url) return <SentMedia message={message} name={name} url={message.media_url} />;
  return message.has_media ? <GatewayMedia message={message} name={name} /> : null;
}
