import { IconButton } from '@/components/mobile/IconButton';
import type { ComposerDictation } from '@/features/dictation/useComposerDictation';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  dictation: ComposerDictation;
  /** What the box holds now; the heard words go after it. */
  typed: string;
  /** The box is off; a mic already listening can still be stopped. */
  disabled: boolean;
  testID: string;
}

/** The mic beside Send: tap and speak, tap stop when done. Not drawn on a phone without a recognizer. */
export function ComposerMic({ dictation, typed, disabled, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!dictation.available) return null;
  const { listening } = dictation;
  return (
    <IconButton
      icon={{ name: listening ? 'stop' : 'mic' }}
      label={t(listening ? 'crmApp.dictation.stop' : 'crmApp.composer.speak')}
      onPress={() => dictation.toggle(typed)}
      disabled={disabled && !listening}
      variant={listening ? 'filled' : 'plain'}
      testID={`${testID}-mic`}
    />
  );
}
