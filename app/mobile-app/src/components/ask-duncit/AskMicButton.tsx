import { aiSwitchedOffNotice } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { raiseAiLimit } from '@/stores/ai-limit.store';
import { AskIconButton } from './AskIconButton';

interface Props {
  /** AI is switched off for the member: the mic looks off, and pressing it says why. */
  off: boolean;
  onStart: () => void;
}

/** The composer's mic: starts listening. Off, it can still be reached and pressed, and opens the AI dialog. */
export function AskMicButton({ off, onStart }: Readonly<Props>) {
  const { t } = useTranslation();
  const explain = () => raiseAiLimit(aiSwitchedOffNotice());
  return (
    <AskIconButton
      icon="mic-none"
      label={t('askDuncit.voice.start')}
      off={off}
      onPress={off ? explain : onStart}
    />
  );
}
