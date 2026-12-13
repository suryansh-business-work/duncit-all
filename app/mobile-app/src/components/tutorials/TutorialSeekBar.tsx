import { Text, XStack } from 'tamagui';
import { formatTutorialDuration } from '@duncit/utils';

import { AppSlider } from '@/components/AppSlider';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  id: string;
  position: number;
  duration: number;
  /** How much of the video is loaded around the playhead, 0..1 (bufferedFraction). */
  buffered: number;
  onSeek: (seconds: number) => void;
}

/** Where the video is, draggable, with the loaded part and the time beside it. mWeb twin: LearningSeekBar. */
export function TutorialSeekBar({ id, position, duration, buffered, onSeek }: Readonly<Props>) {
  const { t } = useTranslation();
  const max = Math.max(1, Math.floor(duration));
  const at = formatTutorialDuration(position);
  const total = formatTutorialDuration(duration);
  return (
    <XStack alignItems="center" gap={12}>
      <AppSlider
        testID={`tutorial-seek-${id}`}
        aria-label={t('mweb.tutorials.seekLabel')}
        aria-valuetext={t('mweb.tutorials.seekValue', { vars: { position: at, duration: total } })}
        flex={1}
        size="$2"
        min={0}
        max={max}
        step={1}
        disabled={duration <= 0}
        value={[Math.min(Math.floor(position), max)]}
        buffered={buffered}
        onValueChange={([seconds]) => onSeek(seconds ?? 0)}
      />
      <Text testID={`tutorial-time-${id}`} fontSize={12} color="$color">
        {at} / {total}
      </Text>
    </XStack>
  );
}
