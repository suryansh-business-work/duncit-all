import { Input, Text, TextArea, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import type { SurveyQuestion } from '@/graphql/onboarding-survey';
import { CALM_FIELD } from './calmField';
import { SurveyOption } from './SurveyOption';
import type { Answer } from './useOnboardingFlow';

interface Props {
  question: SurveyQuestion;
  answer: Answer;
  onChange: (patch: Partial<Answer>) => void;
  onToggle: (option: string) => void;
  /** Required and still empty after Next: say so under the question. */
  missing: boolean;
}

/** One survey question: its label, help, input and the required warning. */
export function SurveyQuestionBlock({
  question: q,
  answer: a,
  onChange,
  onToggle,
  missing,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      <Text fontSize={14} fontWeight="600" color="$color">
        {q.label}
        {q.required ? ' *' : ''}
      </Text>
      {q.help ? (
        <Text fontSize={12} color="$muted">
          {q.help}
        </Text>
      ) : null}
      {q.type === 'TEXT' && (
        <Input
          aria-label={q.label}
          testID={`q-${q.qid}`}
          value={a.value}
          onChangeText={(value) => onChange({ value })}
          {...CALM_FIELD}
        />
      )}
      {q.type === 'TEXTAREA' && (
        <TextArea
          aria-label={q.label}
          testID={`q-${q.qid}`}
          value={a.value}
          onChangeText={(value) => onChange({ value })}
          {...CALM_FIELD}
          minHeight={90}
        />
      )}
      {q.type === 'MCQ' &&
        q.options.map((opt) => (
          <SurveyOption
            key={opt}
            testID={`opt-${q.qid}-${opt}`}
            label={opt}
            multi={!!q.multi}
            selected={q.multi ? a.values.includes(opt) : a.value === opt}
            onPress={() => (q.multi ? onToggle(opt) : onChange({ value: opt }))}
          />
        ))}
      {missing ? (
        <Text testID={`required-${q.qid}`} role="alert" fontSize={12} color="$danger">
          {t('mweb.surveyOnboarding.fieldRequired')}
        </Text>
      ) : null}
    </YStack>
  );
}
