import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { StackScreen } from '@/components/StackScreen';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { AutoPodFields } from '@/components/club-admin/auto-pod/AutoPodFields';
import {
  blankAutoPodForm,
  makeAutoPodSchema,
  type AutoPodFormValues,
} from '@/components/club-admin/auto-pod/autoPod.form';
import { StepperLayout } from '@/components/create-pod/StepperLayout';
import { useClubAutoPodEditor } from '@/hooks/useClubAutoPodEditor';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

type EditorRoute = RouteProp<RootStackParamList, 'ClubAutoPodEditor'>;

/**
 * The Club Admin's "New Auto Pod" — /clubs/:clubId/auto-pods/new, the twin of
 * mWeb's `ClubAutoPodEditorPage` (rule 27). The club's category is fixed, so a
 * club without one is told to set it first, as on mWeb. Saving opens the club
 * Auto Pods queue: an Auto Pod is not a pod yet, so it never shows in the
 * club's pods list.
 */
export function ClubAutoPodEditorScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { clubId } = useRoute<EditorRoute>().params;
  const editor = useClubAutoPodEditor(clubId, t('mweb.common.somethingWentWrong'));
  const { club } = editor;
  const schema = useMemo(() => makeAutoPodSchema(t), [t]);
  const form = useForm<AutoPodFormValues>({
    resolver: zodResolver(schema),
    defaultValues: blankAutoPodForm,
    mode: 'onTouched',
  });
  const failed = form.formState.submitCount > 0 && !form.formState.isValid;

  const save = form.handleSubmit(async (values) => {
    if (await editor.submit(values)) {
      navigation.replace('ClubAutoPods', { notice: 'opened' });
    }
  });

  const footer = (
    <DuncitButton
      testID="club-auto-pod-submit"
      label={editor.busy ? t('podForm.autoPod.saving') : t('podForm.autoPod.rollOut')}
      loading={editor.busy}
      disabled={editor.busy}
      fullWidth
      onPress={() => {
        save().catch(() => undefined);
      }}
    />
  );

  return (
    <StackScreen title={t('mweb.autoPods.newTitle')} testID="club-auto-pod-editor-screen">
      {editor.isLoading ? (
        <YStack flex={1} alignItems="center" justifyContent="center">
          <Spinner
            role="progressbar"
            aria-label={t('mweb.a11y.loading')}
            testID="club-auto-pod-editor-loading"
            color="$primary"
          />
        </YStack>
      ) : null}
      {editor.hasError ? (
        <YStack paddingVertical={16} paddingHorizontal={spacing.screen}>
          <LoadErrorNotice testID="club-auto-pod-editor-error" onRetry={editor.refetch} />
        </YStack>
      ) : null}
      {editor.notFound ? (
        <Text
          testID="club-auto-pod-editor-not-found"
          padding={16}
          paddingHorizontal={spacing.screen}
          fontSize={14}
          color="$muted"
        >
          {t('clubAdmin.editor.notFound')}
        </Text>
      ) : null}
      {club && !club.category_id ? (
        <YStack
          paddingVertical={16}
          paddingHorizontal={spacing.screen}
          gap={12}
          alignItems="flex-start"
        >
          <Text
            testID="club-auto-pod-editor-no-category"
            role="alert"
            fontSize={14}
            color="$danger"
          >
            {t('mweb.autoPods.clubCategoryMissing')}
          </Text>
          <DuncitButton
            testID="club-auto-pod-editor-back"
            label={t('mweb.autoPods.backToClubPods')}
            variant="outline"
            onPress={() => navigation.goBack()}
          />
        </YStack>
      ) : null}
      {club?.category_id ? (
        <StepperLayout
          footer={
            <YStack gap={8}>
              {failed ? (
                <Text testID="club-auto-pod-editor-fix" role="alert" fontSize={13} color="$danger">
                  {t('podForm.autoPod.fixErrors')}
                </Text>
              ) : null}
              {editor.saveError ? (
                <Text
                  testID="club-auto-pod-editor-save-error"
                  role="alert"
                  fontSize={13}
                  color="$danger"
                >
                  {editor.saveError}
                </Text>
              ) : null}
              {footer}
            </YStack>
          }
        >
          <YStack paddingVertical={16} paddingHorizontal={spacing.screen} gap={16}>
            <YStack gap={4}>
              <Text fontSize={12} color="$muted">
                {t('mweb.autoPods.clubEyebrow', { vars: { club: club.club_name } })}
              </Text>
              <Text testID="club-auto-pod-editor-hint" fontSize={13} color="$color">
                {t('mweb.autoPods.clubHint', { vars: { club: club.club_name } })}
              </Text>
            </YStack>
            <AutoPodFields form={form} products={editor.products} />
          </YStack>
        </StepperLayout>
      ) : null}
    </StackScreen>
  );
}
