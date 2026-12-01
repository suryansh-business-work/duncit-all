import { useState } from 'react';
import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { crmSafeHref } from '@duncit/utils';

import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { shareRemoteFile } from '@/services/files';
import { SeekBar } from './SeekBar';
import { TabIconButton } from './tabs/TabIconButton';

const SCOPE = 'crm-app/RecordingPlayer';

/** The recording's file name when it is shared: the call's id with the file's own extension. */
export function recordingFileName(id: string, url: string): string {
  const path = url.split('?', 1).join('');
  const file = path.slice(path.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  return `recording-${id}.${dot > 0 ? file.slice(dot + 1) : 'mp3'}`;
}

interface Props {
  /** The call's id, which names the shared file. */
  id: string;
  url: string;
  /** The call's own length, shown until the recording's is known. */
  seconds: number;
}

/** A call's recording: play or pause, move through it, open the file (the portal's button) or share it. */
export function RecordingPlayer({ id, url, seconds }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const player = useAudioPlayer({ uri: url });
  const { playing, currentTime, duration } = useAudioPlayerStatus(player);
  const [failed, setFailed] = useState(false);
  const href = crmSafeHref(url);
  const label = playing ? t('crmApp.activity.pause') : t('crmApp.activity.play');

  const seek = (to: number) => fireAndForget(player.seekTo(to), logs.crmApp, SCOPE, 'seek');
  const toggle = () => {
    if (playing) return player.pause();
    // Played to its end: from the start again.
    if (duration > 0 && currentTime >= duration) seek(0);
    return player.play();
  };
  const share = async () => {
    setFailed(false);
    try {
      setFailed(!(await shareRemoteFile(url, recordingFileName(id, url))));
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'share', { error });
      setFailed(true);
    }
  };

  return (
    <YStack gap="$1" testID="comm-recording">
      <XStack alignItems="center" gap="$2">
        <XStack
          role="button"
          aria-label={label}
          onPress={toggle}
          width={MOBILE.touch}
          height={MOBILE.touch}
          alignItems="center"
          justifyContent="center"
          testID="comm-play"
        >
          <MaterialIcons
            name={playing ? 'pause-circle' : 'play-circle'}
            size={36}
            color={theme.accentText?.val}
          />
        </XStack>
        <SeekBar
          position={currentTime || 0}
          duration={duration || seconds}
          label={t('crmApp.activity.seek')}
          onSeek={seek}
          testID="comm-seek"
        />
      </XStack>
      <XStack gap="$1" justifyContent="flex-end">
        {href ? (
          <TabIconButton
            icon="open-in-new"
            label={t('crm.components.openRecording')}
            onPress={() => fireAndForget(Linking.openURL(href), logs.crmApp, SCOPE, 'open')}
            tone="accent"
            testID="comm-open-recording"
          />
        ) : null}
        <TabIconButton
          icon="share"
          label={t('crmApp.activity.shareRecording')}
          onPress={() => fireAndForget(share(), logs.crmApp, SCOPE, 'share')}
          tone="accent"
          testID="comm-share-recording"
        />
      </XStack>
      {failed ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="comm-share-failed">
          {t('crmApp.activity.shareFailed')}
        </Text>
      ) : null}
    </YStack>
  );
}
