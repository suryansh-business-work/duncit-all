import { useEffect, useState } from 'react';
import { useLazyQuery, useMutation, useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Box, CircularProgress } from '@mui/material';
import { useProductVisibility } from '@duncit/app-settings';
import {
  ACTIVE_SURVEY_FOR,
  ONBOARDING_INTRO,
  REQUEST_MEETING,
  SUBMIT_SURVEY_RESPONSE,
  type ActiveSurvey,
  type OnboardingIntro,
  type OnboardingIntroResult,
  type SurveyKind,
} from './queries';
import { gateHeading, introFieldFor, taxonomyOf, type Step } from './gateSteps';
import CategoryStep, { type CategoryLabels, type CategoryScope } from './CategoryStep';
import CategorySummaryBanner from './CategorySummaryBanner';
import IntroStep from './IntroStep';
import SurveyStepper, { type SurveyAnswerInput, type SurveyAnswerState } from './SurveyStepper';
import SubmittedSummary from './SubmittedSummary';
import MeetingForm, { type MeetingInput } from './MeetingForm';
import GateHeader from './GateHeader';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import GateThanks from './GateThanks';
import SocialHandlesSection from './SocialHandlesSection';
import { getGateDraft, setGateDraft, clearGateDraft } from './draft';
import { formatDateTime } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { useScrollTopOnChange } from '../../app/pageScroll';
import PinnedActionPage from '../../components/PinnedActionPage';

/**
 * Gate before "Register a Venue" / "Become a Host" / "List your product": pick
 * the Super → Category → Sub, then the matching survey (skipped when none),
 * then book an onboarding slot. Ends on a thank-you — the onboarding team takes
 * it from the booked meeting (no redirect to the partner portal).
 */
export default function SurveyGatePage() {
  const { t } = useTranslation();
  const params = useParams<{ kind: string }>();
  const navigate = useNavigate();
  const kind = (params.kind?.toUpperCase() as SurveyKind) || 'VENUE';
  // "List your product" is a product surface: with the system flag off the
  // journey does not exist, so the gate treats ECOMM as an unknown kind rather
  // than booking an onboarding meeting for a feature nobody can reach.
  const { pending: productsPending, visible: productsVisible } = useProductVisibility();
  const { data: introData, loading: introPending } = useQuery<OnboardingIntroResult>(
    ONBOARDING_INTRO,
  );
  const knownKind = kind === 'VENUE' || kind === 'HOST' || kind === 'ECOMM' || kind === 'CLUB_ADMIN';
  const valid = knownKind && (kind !== 'ECOMM' || productsVisible);
  const [step, setStep] = useState<Step>('loading');
  useScrollTopOnChange(step); // intro → category → survey → meeting: each opens at the top
  const [survey, setSurvey] = useState<ActiveSurvey | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<SurveyAnswerInput[]>([]);
  const [surveyAnswers, setSurveyAnswers] = useState<SurveyAnswerState>({});
  const [scope, setScope] = useState<CategoryScope | null>(null);
  const [labels, setLabels] = useState<CategoryLabels>({ super: '', category: '', sub: '' });
  const [resolving, setResolving] = useState(false);
  const [bookedSlot, setBookedSlot] = useState('');
  const [meetingError, setMeetingError] = useState<string | null>(null);

  const [resolveSurvey] = useLazyQuery<{ activeSurveyFor: ActiveSurvey | null }>(ACTIVE_SURVEY_FOR, { fetchPolicy: 'network-only' });
  const [submitSurvey, { loading: submittingSurvey }] = useMutation<any>(SUBMIT_SURVEY_RESPONSE);
  const [requestMeeting, { loading: requesting }] = useMutation<any>(REQUEST_MEETING);

  useEffect(() => {
    // Nothing is decided until the flag set + intro copy land — redirecting or
    // skipping the intro on the first paint would bounce a valid gate that is
    // merely still loading.
    if (productsPending || introPending) return;
    if (!valid) { navigate('/hosts-venues', { replace: true }); return; }
    // Restore an in-progress draft (category + survey answers + step) so a Back
    // navigation returns here instead of restarting. Always walk the full gate —
    // requestMeeting upserts per (user, kind), so re-submitting only updates it.
    const draft = getGateDraft(kind);
    if (draft) {
      setScope(draft.scope);
      setLabels(draft.labels ?? { super: '', category: '', sub: '' });
      setSurvey(draft.survey);
      setSurveyAnswers(draft.answers);
      setSubmittedAnswers(draft.submittedAnswers);
      setStep(draft.step);
    } else {
      // A blank intro field for this kind skips straight to the category picker.
      setStep(introFieldFor(kind, introData?.onboardingIntro) ? 'intro' : 'category');
    }
  }, [valid, productsPending, introPending]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist the draft while the user is inside the gate; clear it once booked.
  useEffect(() => {
    if (step === 'thanks') { clearGateDraft(kind); return; }
    if (step === 'loading') return;
    setGateDraft(kind, { step, scope, labels, survey, answers: surveyAnswers, submittedAnswers });
  }, [step, scope, labels, survey, surveyAnswers, submittedAnswers, kind]);

  const afterSurvey = () => setStep('meeting');

  // Back steps one phase (meeting → survey/category, survey → category) with the
  // survey answers + category selection intact (kept in state + the draft cache);
  // only leaves the gate when already at the first phase.
  const goBackStep = () => {
    if (step === 'meeting') {
      setStep(survey ? 'survey' : 'category');
      return;
    }
    if (step === 'survey') {
      setStep('category');
      return;
    }
    // 'category' and 'intro' are both first phases — either leaves the gate.
    navigate(-1);
  };

  const onCategory = async (picked: CategoryScope, pickedLabels: CategoryLabels) => {
    setScope(picked);
    setLabels(pickedLabels);
    setResolving(true);
    try {
      const { data } = await resolveSurvey({ variables: { kind, ...picked } });
      const s = data?.activeSurveyFor ?? null;
      setSurvey(s);
      // Re-prompt the survey on every visit until the meeting is requested — we
      // no longer skip it just because a response was submitted before.
      if (s) { setStep('survey'); return; }
      afterSurvey();
    } finally {
      setResolving(false);
    }
  };

  const onSurvey = async (answers: SurveyAnswerInput[]) => {
    setSubmittedAnswers(answers);
    if (survey) {
      try { await submitSurvey({ variables: { survey_id: survey.id, answers } }); } catch { /* don't block */ }
    }
    afterSurvey();
  };

  const onMeeting = async (input: MeetingInput) => {
    setMeetingError(null);
    try {
      const taxonomy = taxonomyOf(scope);
      await requestMeeting({ variables: { kind, input: { ...input, ...taxonomy } } });
      setBookedSlot(input.requested_at);
      setStep('thanks');
    } catch (e) {
      setMeetingError(e instanceof Error ? e.message : t('mweb.surveyGate.couldNotBookTheSlotPlease'));
    }
  };

  if (step === 'loading') {
    return <Box data-testid="survey-gate-loading" sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}><CircularProgress /></Box>;
  }

  const heading = gateHeading(step, kind, survey, t);

  const slotLabel = bookedSlot ? formatDateTime(bookedSlot) : '';

  return (
    <PinnedActionPage>
      <Box data-testid="survey-gate-page" sx={{ maxWidth: 680, mx: 'auto', pb: { xs: 10, sm: 8 }, ...RISE_CHILDREN_SX }}>
        <GateHeader title={heading} onBack={goBackStep} />
        {step === 'intro' && (
          <IntroStep html={introFieldFor(kind, introData?.onboardingIntro)} onContinue={() => setStep('category')} />
        )}
        {step === 'category' && (
          <CategoryStep
            submitting={resolving}
            onContinue={onCategory}
            initialScope={scope ?? undefined}
          />
        )}
        {step === 'survey' && survey && (
          <>
            <CategorySummaryBanner labels={labels} onChange={() => setStep('category')} />
            <SurveyStepper
              survey={survey}
              submitting={submittingSurvey}
              onSubmit={onSurvey}
              answers={surveyAnswers}
              setAnswers={setSurveyAnswers}
            />
          </>
        )}
        {step === 'meeting' && (
          <>
            <CategorySummaryBanner labels={labels} onChange={() => setStep('category')} />
            {survey && <SubmittedSummary survey={survey} answers={submittedAnswers} />}
            <MeetingForm kind={kind} submitting={requesting} error={meetingError} onSubmit={onMeeting} onBack={goBackStep} />
          </>
        )}
        {step === 'thanks' && <GateThanks slotLabel={slotLabel} />}
        {step !== 'thanks' && <SocialHandlesSection handles={introData?.onboardingIntro.social_handles} brandLinks={introData?.brandSocialLinks} />}
      </Box>
    </PinnedActionPage>
  );
}
