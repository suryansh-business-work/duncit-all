import { useState } from 'react';
import { useLazyQuery, useMutation, useQuery } from '@apollo/client/react';
import type { EarnTranslate } from '../labels';
import type { CategoryScope } from './CategoryStep';
import type { SurveyAnswerInput } from './SurveyStepper';
import {
  ACTIVE_SURVEY_FOR,
  MY_HOST_TAKEN_CATEGORY_IDS,
  SUBMIT_HOST_REQUEST,
  type ActiveSurvey,
  type SubmitHostRequestData,
  type SubmitHostRequestInput,
} from './queries';

export type HostApplyStep = 'category' | 'survey' | 'success';

/** The survey being answered and the category it was resolved for. */
export interface HostApplySurvey {
  scope: CategoryScope;
  survey: ActiveSurvey;
}

type ActiveSurveyData = { activeSurveyFor: ActiveSurvey | null };

/** The category's HOST survey, or null when it has none (or nothing came back). */
export const surveyFrom = (data: ActiveSurveyData | undefined): ActiveSurvey | null =>
  data?.activeSurveyFor ?? null;

/** The request input: blank ids are sent as null, each answer as value + values. */
export const hostRequestInput = (
  picked: CategoryScope,
  answers: SurveyAnswerInput[],
  surveyId: string | null,
): SubmitHostRequestInput => ({
  super_category_id: picked.super_category_id || null,
  category_id: picked.category_id || null,
  sub_category_id: picked.sub_category_id || null,
  survey_id: surveyId,
  answers: answers.map((a) => ({ qid: a.qid, value: a.value ?? null, values: a.values ?? [] })),
});

/**
 * The host-apply state machine: pick a category, resolve that category's HOST
 * survey (skipped when none), then `submitHostRequest`. Failures go to the
 * surface's `onError` with the server's message, or the shared fallback copy.
 */
export function useHostApplyFlow(t: EarnTranslate, onError: (message: string) => void) {
  const [step, setStep] = useState<HostApplyStep>('category');
  const [active, setActive] = useState<HostApplySurvey | null>(null);
  const [resolving, setResolving] = useState(false);

  const [resolveSurvey] = useLazyQuery<ActiveSurveyData>(ACTIVE_SURVEY_FOR, { fetchPolicy: 'network-only' });
  const takenQ = useQuery<{ myHostTakenCategoryIds: string[] }>(MY_HOST_TAKEN_CATEGORY_IDS, {
    fetchPolicy: 'cache-and-network',
  });
  const [submitRequest, { loading: submitting }] = useMutation<SubmitHostRequestData>(SUBMIT_HOST_REQUEST);

  const fail = (e: unknown) => {
    onError(e instanceof Error && e.message ? e.message : t('mweb.hostApply.couldNotSubmitYourRequestPlease'));
  };

  const submit = async (picked: CategoryScope, answers: SurveyAnswerInput[], surveyId: string | null) => {
    try {
      await submitRequest({ variables: { input: hostRequestInput(picked, answers, surveyId) } });
      setStep('success');
    } catch (e) {
      fail(e);
    }
  };

  const chooseCategory = async (picked: CategoryScope) => {
    setResolving(true);
    try {
      const { data } = await resolveSurvey({ variables: { kind: 'HOST', ...picked } });
      const survey = surveyFrom(data);
      if (survey) {
        setActive({ scope: picked, survey });
        setStep('survey');
        return;
      }
      await submit(picked, [], null);
    } catch (e) {
      fail(e);
    } finally {
      setResolving(false);
    }
  };

  // submit() reports its own failure; the catch only keeps the promise handled.
  const submitSurvey = (target: HostApplySurvey, answers: SurveyAnswerInput[]) => {
    submit(target.scope, answers, target.survey.id).catch(fail);
  };

  return {
    step,
    active,
    takenIds: takenQ.data?.myHostTakenCategoryIds ?? [],
    busy: resolving || submitting,
    submitting,
    chooseCategory,
    submitSurvey,
  };
}
