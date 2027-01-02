import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLocation, useNavigate } from 'react-router';
import { getSafeRedirectPath } from '../utils/redirect';
import { reportJourneyStep } from '../lib/short-link-journey';
import {
  Alert,
  Box,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { SuperCategoryGroup } from './signup-survey/SuperCategoryGroup';
import { useSurveyTree } from './signup-survey/useSurveyTree';
import {
  MIN_PICKS,
  SAVE_INTERESTS,
  SURVEY_DATA,
  surveySchema,
} from './signup-survey/queries';
import SubmitFooter from './signup-survey/SubmitFooter';
import AuthPodBanner from '../components/AuthPodBanner';
import { RISE_CHILDREN_SX } from '../components/motion/riseChildren';
import { readWelcome, SurveyLoading, VerifyEmailNotice } from '../components/signup-welcome';
import { useTranslation } from '../i18n/useTranslation';

export default function SignupSurveyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // Set only for an account signup has just made.
  const welcome = readWelcome(location.state);
  const { data, loading, error } = useQuery<any>(SURVEY_DATA, {
    fetchPolicy: 'cache-and-network',
  });
  const [saveInterests, { loading: saving }] = useMutation<any>(SAVE_INTERESTS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [opError, setOpError] = useState<string | null>(null);

  useEffect(() => {
    setSelected(new Set(data?.me?.interest_category_ids ?? []));
  }, [data?.me?.interest_category_ids]);

  const { supers, childrenByParent, total, superIds } = useSurveyTree(data?.categoryTree);

  useEffect(() => {
    if (!superIds.size) return;
    setSelected((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of prev) {
        if (superIds.has(id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [superIds]);

  const toggle = (id: string) => {
    if (superIds.has(id)) return;
    setOpError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // The survey is a stop on the way: resume whatever deep link sent the user to
  // login (an emailed /booking/:id) instead of dumping them on the home page.
  const goOn = () =>
    navigate(getSafeRedirectPath(new URLSearchParams(location.search).get('redirect')) || '/');

  const submit = async () => {
    setOpError(null);
    const category_ids = Array.from(selected);
    const checked = surveySchema.safeParse({ category_ids });
    if (!checked.success) {
      setOpError(checked.error.issues[0].message);
      return;
    }
    try {
      await saveInterests({ variables: { category_ids } });
      // Reported from the submit success itself, not from leaving the page —
      // navigating away without saving is not a finished survey.
      reportJourneyStep('SURVEY_DONE');
      goOn();
    } catch (e: any) {
      setOpError(e?.errors?.[0] ?? e.message ?? 'Could not save your interests');
    }
  };

  if (loading && !data) {
    return <SurveyLoading justJoined={welcome !== null} />;
  }
  const skip = (
    <DuncitButton data-testid="survey-skip" variant="text" onClick={goOn} sx={{ alignSelf: 'flex-start' }}>
      {t('mweb.interests.skip')}
    </DuncitButton>
  );

  if (error) {
    return (
      <Stack spacing={1}>
        <Alert severity="error" data-testid="survey-error">{error.message}</Alert>
        {skip}
      </Stack>
    );
  }

  const count = selected.size;
  const progress = Math.min(100, Math.round((count / Math.max(MIN_PICKS, 1)) * 100));
  const canSubmit = count >= MIN_PICKS && !saving;

  return (
    <Stack
      spacing={3}
      data-testid="survey-screen"
      sx={{
        maxWidth: 760,
        mx: 'auto',
        width: '100%',
        pb: 'calc(env(safe-area-inset-bottom) + 96px)',
      }}
    >
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 5,
          pt: 0.5,
          pb: 1,
          px: 0.25,
          backdropFilter: 'blur(10px)',
        }}
      >
        {/* Themed: a green bar on its own 12% track — native's SurveyProgress. */}
        <LinearProgress
          variant="determinate"
          value={progress}
          data-testid="survey-progress"
          aria-label={t('mweb.a11y.surveyProgress')}
          sx={{ '& .MuiLinearProgress-bar': { borderRadius: '999px' } }}
        />
      </Box>

      <AuthPodBanner />
      {welcome?.verifyEmail && <VerifyEmailNotice email={welcome.verifyEmail} />}

      <Box>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 600 }}>
          What's your vibe? ✨
        </Typography>
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>
          Pick at least {MIN_PICKS} interests across categories to find your tribe.
        </Typography>
        {skip}
      </Box>

      <Stack spacing={2} sx={{ pb: 1, ...RISE_CHILDREN_SX }}>
        {supers.map((superCategory) => (
          <SuperCategoryGroup
            key={superCategory.id}
            superCategory={superCategory}
            childrenByParent={childrenByParent}
            selected={selected}
            onToggle={toggle}
          />
        ))}
      </Stack>

      {opError && <Alert severity="error" data-testid="survey-op-error">{opError}</Alert>}

      <SubmitFooter
        count={count}
        total={total}
        saving={saving}
        canSubmit={canSubmit}
        onSubmit={submit}
      />
    </Stack>
  );
}
