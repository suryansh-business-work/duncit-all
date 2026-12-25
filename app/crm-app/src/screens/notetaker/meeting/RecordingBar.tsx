import { useState } from 'react';
import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { CrmAppNotetakerRecordingDocument } from '@/graphql/notetaker';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

/**
 * The portal's Recording panel on a phone: each button asks for a signed link,
 * which the server writes on the meeting, and hands it to the phone's browser
 * to play or to save.
 */
export function RecordingBar({ meetingId }: Readonly<{ meetingId: string }>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<'play' | 'download' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (mode: 'play' | 'download') => {
    setBusy(mode);
    setError(null);
    try {
      const { openNotetakerRecording } = await gqlRequest(CrmAppNotetakerRecordingDocument, {
        id: meetingId,
        download: mode === 'download',
      });
      await Linking.openURL(openNotetakerRecording.url);
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(null);
    }
  };
  const press = (mode: 'play' | 'download') =>
    fireAndForget(open(mode), logs.crmApp, 'crm-app/NotetakerRecording', mode);

  return (
    <YStack gap="$2" testID="meeting-recording">
      <Text fontWeight="700" role="heading">
        {t('notetaker.recording.title')}
      </Text>
      <XStack flexWrap="wrap" gap="$2">
        <DuncitButton
          label={t('notetaker.recording.play')}
          onPress={() => press('play')}
          variant="outline"
          size="sm"
          loading={busy === 'play'}
          disabled={busy !== null}
          testID="meeting-recording-play"
        />
        <DuncitButton
          label={t('notetaker.recording.download')}
          onPress={() => press('download')}
          variant="outline"
          size="sm"
          loading={busy === 'download'}
          disabled={busy !== null}
          testID="meeting-recording-download"
        />
      </XStack>
      {error ? (
        <Text color="$danger" role="alert" testID="meeting-recording-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
