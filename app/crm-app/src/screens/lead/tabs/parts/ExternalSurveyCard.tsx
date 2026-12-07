import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { formatDateTime, formatDay, formatElapsedMs } from '@duncit/datetime';
import {
  externalSurveyAnswerView,
  externalSurveyAudienceKey,
  externalSurveyDurationMs,
  externalSurveyRespondedAt,
  type ExternalSurveyAnswerLike,
} from '@duncit/utils';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { RADII } from '@/constants/design';
import { ToneChip } from '@/components/ToneChip';
import type { CrmAppLeadExternalSurveysQuery } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { Chip } from './Chips';

export type ExternalSurveyRecord = CrmAppLeadExternalSurveysQuery['crmLeadExternalSurveys'][number];

interface Props {
  response: ExternalSurveyRecord;
  /** The newest response starts open; the rest start closed, as the portal's accordions do. */
  defaultOpen: boolean;
}

/**
 * One verified response as its own accordion — the survey, who it was for,
 * when and how long it took, then every answer: the portal's
 * ExternalSurveyResponseCard.
 */
export function ExternalSurveyCard({ response, defaultOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const durationMs = externalSurveyDurationMs(response.duration_seconds);
  const facts = [
    t('externalSurveyRecords.answeredOn', {
      vars: { date: formatDateTime(externalSurveyRespondedAt(response)) },
    }),
    durationMs === null
      ? null
      : t('externalSurveyRecords.took', { vars: { time: formatElapsedMs(durationMs) } }),
    t('externalSurveyRecords.answeredCount', {
      vars: { answered: response.answered_count, total: response.question_count },
    }),
  ].filter((fact): fact is string => fact !== null);
  const answerText = (item: ExternalSurveyAnswerLike) => {
    const view = externalSurveyAnswerView(item);
    if (view.kind === 'key') return t(view.key);
    if (view.kind === 'date') return formatDay(view.day) || view.day;
    return view.text;
  };
  const respondent = [response.name, response.email].filter(Boolean).join(' · ');

  return (
    <YStack
      testID={`external-survey-${response.id}`}
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={RADII.md}
      overflow="hidden"
    >
      <XStack
        testID={`external-survey-${response.id}-toggle`}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={response.survey_title}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.control}
        alignItems="center"
        gap="$2"
        padding="$3"
      >
        <YStack flex={1} gap="$1">
          <XStack alignItems="center" gap="$2" flexWrap="wrap">
            <Text fontWeight="700">{response.survey_title}</Text>
            <Chip label={t(externalSurveyAudienceKey(response.audience))} />
            <ToneChip
              label={t(
                response.email_verified
                  ? 'externalSurveys.common.verified'
                  : 'externalSurveys.common.notVerified',
              )}
              tone={response.email_verified ? 'success' : 'default'}
              testID={`external-survey-verified-${response.id}`}
            />
          </XStack>
          <Text color="$muted" fontSize="$2" testID={`external-survey-facts-${response.id}`}>
            {facts.join(' · ')}
          </Text>
        </YStack>
        <MaterialIcons
          name={open ? 'expand-less' : 'expand-more'}
          size={22}
          color={theme.muted?.val}
          accessibilityElementsHidden
        />
      </XStack>
      {open ? (
        <YStack gap="$2" paddingHorizontal="$3" paddingBottom="$3">
          {respondent ? (
            <Text color="$muted" fontSize="$2" testID={`external-survey-respondent-${response.id}`}>
              {t('externalSurveyRecords.answeredBy', { vars: { name: respondent } })}
            </Text>
          ) : null}
          {response.items.length === 0 ? (
            <Text color="$muted">{t('externalSurveyRecords.noQuestions')}</Text>
          ) : null}
          {response.items.map((item) => {
            const skipped = !item.answer.trim();
            return (
              <YStack key={item.qid} gap="$0.5">
                <Text color="$muted" fontSize="$2" fontWeight="700">
                  {item.title}
                </Text>
                <Text
                  color={skipped ? '$muted' : '$color'}
                  fontStyle={skipped ? 'italic' : 'normal'}
                  testID={`external-survey-answer-${item.qid}`}
                >
                  {answerText(item)}
                </Text>
              </YStack>
            );
          })}
        </YStack>
      ) : null}
    </YStack>
  );
}
