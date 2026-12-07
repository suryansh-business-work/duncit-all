import { Text } from 'tamagui';

import type { ComposerDictation } from '@/features/dictation/useComposerDictation';
import type { DictationProblem } from '@/features/dictation/useNoteDictation';
import { useTranslation } from '@/hooks/useTranslation';

const PROBLEM_KEYS: Record<DictationProblem, string> = {
  PERMISSION: 'crmApp.composer.micPermission',
  FAILED: 'crmApp.composer.micFailed',
};

interface Props {
  dictation: ComposerDictation;
  testID: string;
}

/** Under a chat box: that the mic is listening, or why it could not. */
export function ComposerVoiceStatus({ dictation, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (dictation.listening) {
    return (
      <Text color="$muted" fontSize="$2" aria-live="polite" testID={`${testID}-listening`}>
        {t('crmApp.dictation.listening')}
      </Text>
    );
  }
  if (!dictation.problem) return null;
  return (
    <Text color="$danger" fontSize="$2" role="alert" testID={`${testID}-mic-problem`}>
      {t(PROBLEM_KEYS[dictation.problem])}
    </Text>
  );
}
