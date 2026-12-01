import { aiSwitchedOffNotice } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { raiseAiLimit } from '@/stores/ai-limit.store';
import { AskIconButton } from './AskIconButton';

interface Props {
  recording: boolean;
  transcribing: boolean;
  /** AI is switched off for the member: the mic looks off, and pressing it says why. */
  off: boolean;
  onToggle: () => void;
}

/** The composer's mic. Off, it can still be reached and pressed, and opens the AI dialog. */
export function AskMicButton({ recording, transcribing, off, onToggle }: Readonly<Props>) {
  const { t } = useTranslation();
  const explain = () => raiseAiLimit(aiSwitchedOffNotice());
  return (
    <AskIconButton
      icon="mic-none"
      label={t(recording ? 'askDuncit.voice.stop' : 'askDuncit.voice.start')}
      active={recording}
      off={off}
      busy={transcribing}
      onPress={off && !recording ? explain : onToggle}
    />
  );
}
