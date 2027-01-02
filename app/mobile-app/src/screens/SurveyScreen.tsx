import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PageRise } from '@/animations/PageRise';
import { AppHeader } from '@/components/AppHeader';
import { DuncitButton } from '@/components/DuncitButton';
import { useLoadingRegion } from '@/components/Skeleton';
import { SettingUp, VerifyEmailNotice } from '@/components/signup-welcome';
import { SuperCategoryGroup } from '@/components/survey/SuperCategoryGroup';
import { SurveyFooter } from '@/components/survey/SurveyFooter';
import { SurveyProgress } from '@/components/survey/SurveyProgress';
import { MIN_PICKS } from '@/constants/survey-palette';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useSurveyData, useSurveyTree } from '@/hooks/useSurvey';
import { useTranslation } from '@/hooks/useTranslation';
import { useAuthStore } from '@/stores/auth.store';
import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';
import { useSurveyStore } from '@/stores/survey.store';
import { toErrorMessage } from '@/utils/errors';
import { RefreshScrollView } from '@/components/PullToRefresh';

export function SurveyScreen() {
  const { t } = useTranslation();
  const { data, isLoading, error } = useSurveyData();
  const save = useSurveyStore((s) => s.save);
  const saving = useSurveyStore((s) => s.saving);
  const completeSurvey = useAuthStore((s) => s.completeSurvey);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [opError, setOpError] = useState<string | null>(null);
  const loadingRegion = useLoadingRegion();
  // The footer floats over the scroll and already pads itself by the device's
  // bottom inset, so the room reserved behind it is measured rather than
  // guessed — the same number is too small on a 3-button nav bar.
  const { height: footerHeight, onLayout: onFooterLayout } = useMeasuredHeight();

  const { supers, childrenByParent, total } = useSurveyTree(data?.categoryTree);
  // A brand-new account lands here: greeted once, and forgotten when it leaves.
  const justJoined = useSignupWelcomeStore((s) => s.justJoined);
  const clearWelcome = useSignupWelcomeStore((s) => s.clear);
  useEffect(() => clearWelcome, [clearWelcome]);

  useEffect(() => {
    setSelected(new Set(data?.me?.interest_category_ids ?? []));
  }, [data?.me?.interest_category_ids]);

  const toggle = (id: string) => {
    setOpError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const count = selected.size;
  const progress = Math.min(100, Math.round((count / Math.max(MIN_PICKS, 1)) * 100));
  const canSubmit = count >= MIN_PICKS && !saving;

  const submit = async () => {
    setOpError(null);
    try {
      await save(Array.from(selected));
      completeSurvey();
    } catch (e) {
      setOpError(toErrorMessage(e, 'Could not save your interests'));
    }
  };

  const loader = justJoined ? (
    <SettingUp />
  ) : (
    <YStack alignItems="center" paddingVertical={40}>
      <Spinner testID="survey-loading" color="$primary" {...loadingRegion} />
    </YStack>
  );

  const surveyBody = error ? (
    <Text color="$danger" testID="survey-error" role="alert">
      {toErrorMessage(error)}
    </Text>
  ) : (
    <YStack gap={16}>
      {supers.map((superCategory) => (
        <SuperCategoryGroup
          key={superCategory.id}
          superCategory={superCategory}
          childrenByParent={childrenByParent}
          selected={selected}
          onToggle={toggle}
        />
      ))}
    </YStack>
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <AppHeader minimal />
        <YStack paddingHorizontal={spacing.screen} paddingVertical={4}>
          <SurveyProgress value={progress} />
        </YStack>

        {/* The body rises; the progress bar and the floating footer hold still. */}
        <PageRise>
          <RefreshScrollView
            testID="survey-screen"
            contentContainerStyle={{
              paddingHorizontal: spacing.screen,
              paddingBottom: footerHeight + 16,
              paddingTop: 8,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <YStack gap={4} paddingBottom={24}>
              <VerifyEmailNotice />
              <Text role="heading" fontSize={24} fontWeight="600" color="$color">
                What&apos;s your vibe? ✨
              </Text>
              <Text fontSize={14} color="$muted">
                Pick at least {MIN_PICKS} interests across categories to find your tribe.
              </Text>
              <DuncitButton
                testID="survey-skip"
                variant="ghost"
                label={t('mweb.interests.skip')}
                onPress={completeSurvey}
              />
            </YStack>

            {isLoading && !data ? loader : surveyBody}

            {opError ? (
              <Text marginTop={12} color="$danger" testID="survey-op-error" role="alert">
                {opError}
              </Text>
            ) : null}
          </RefreshScrollView>
        </PageRise>
      </SafeAreaView>

      <SurveyFooter
        onLayout={onFooterLayout}
        count={count}
        total={total}
        saving={saving}
        canSubmit={canSubmit}
        onSubmit={submit}
      />
    </YStack>
  );
}
