import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { IconButton } from '@/components/mobile/IconButton';
import { TextField } from '@/components/TextField';
import { useNoteDictation, type DictationProblem } from '@/features/dictation/useNoteDictation';
import { useTranslation } from '@/hooks/useTranslation';

const PROBLEM_KEYS: Record<DictationProblem, string> = {
  PERMISSION: 'crmApp.dictation.permission',
  FAILED: 'crmApp.dictation.failed',
};

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  hint?: string;
  testID: string;
}

/**
 * A note's text box with a mic beside its label: tap it and speak, and the
 * words are written into the box as they are heard (after anything already
 * typed); tap stop when done. No mic on a phone without a speech recognizer.
 */
export function NoteBodyField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  testID,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name });
  const dictation = useNoteDictation(field.onChange);

  const toggle = () => {
    if (dictation.listening) dictation.stop();
    else
      fireAndForget(
        dictation.start(typeof field.value === 'string' ? field.value : ''),
        logs.crmApp,
        'crm-app/NoteBodyField',
        'start',
      );
  };

  const mic = dictation.available ? (
    <IconButton
      icon={{ name: dictation.listening ? 'stop' : 'mic' }}
      label={t(dictation.listening ? 'crmApp.dictation.stop' : 'crmApp.dictation.start')}
      onPress={toggle}
      variant={dictation.listening ? 'filled' : 'plain'}
      testID={`${testID}-mic`}
    />
  ) : null;

  return (
    <YStack gap="$1">
      <TextField
        control={control}
        name={name}
        label={label}
        hint={hint}
        multiline
        labelAction={mic}
        testID={testID}
      />
      {dictation.listening ? (
        <Text color="$muted" fontSize="$2" aria-live="polite" testID={`${testID}-listening`}>
          {t('crmApp.dictation.listening')}
        </Text>
      ) : null}
      {dictation.problem ? (
        <Text color="$danger" fontSize="$2" role="alert" testID={`${testID}-mic-problem`}>
          {t(PROBLEM_KEYS[dictation.problem])}
        </Text>
      ) : null}
    </YStack>
  );
}
