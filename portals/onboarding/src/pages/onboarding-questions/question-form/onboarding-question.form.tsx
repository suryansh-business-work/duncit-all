import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Switch } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { QUESTION_KINDS, questionKindOptions } from '../question-kinds';
import { QUESTION_LIMITS as LIMITS, splitTags, type OnboardingQuestionFormValues } from './onboarding-question.types';

type Translate = ReturnType<typeof useTranslation>['t'];

interface Props {
  open: boolean;
  title: string;
  initialValues: OnboardingQuestionFormValues;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit(values: OnboardingQuestionFormValues): Promise<void>;
}

const tooLong = (t: Translate, key: string, max: number) =>
  t(`onboarding.onboardingQuestions.validation.${key}`, { vars: { max } });

/** The server's rules (onboardingQuestion.validator.ts), worded from the active catalogue. */
export const buildQuestionSchema = (t: Translate) =>
  z.object({
    kind: z.enum(QUESTION_KINDS),
    question: z
      .string()
      .trim()
      .min(1, t('onboarding.onboardingQuestions.validation.questionRequired'))
      .max(LIMITS.question, tooLong(t, 'questionTooLong', LIMITS.question)),
    answer: z
      .string()
      .trim()
      .min(1, t('onboarding.onboardingQuestions.validation.answerRequired'))
      .max(LIMITS.answer, tooLong(t, 'answerTooLong', LIMITS.answer)),
    tags: z
      .string()
      .refine((line) => splitTags(line).every((tag) => tag.length <= LIMITS.tag), tooLong(t, 'tagTooLong', LIMITS.tag))
      .refine((line) => splitTags(line).length <= LIMITS.tags, tooLong(t, 'tooManyTags', LIMITS.tags)),
    sort_order: z.coerce
      .number<number>()
      .int(t('onboarding.onboardingQuestions.validation.sortWhole'))
      .min(0, t('onboarding.onboardingQuestions.validation.sortNegative')),
    is_active: z.boolean(),
  });

/** Create or edit one onboarding question. */
export default function OnboardingQuestionForm({ open, title, initialValues, saving, error, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset } = useForm<OnboardingQuestionFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(buildQuestionSchema(t)),
    mode: 'onTouched',
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const submit = handleSubmit((values) => onSubmit(values));

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="onboarding-question-form-title" data-testid="question-form-dialog">
      <DialogTitle id="onboarding-question-form-title">{title}</DialogTitle>
      <DialogContent>
        <Stack component="form" noValidate onSubmit={submit} spacing={2} sx={{ mt: 1 }}>
          <RhfTextField control={control} name="kind" select label={t('onboarding.onboardingQuestions.kind')} data-testid="question-form-kind">
            {questionKindOptions(t).map((option) => (
              <MenuItem key={option.value} value={option.value} data-testid={`question-kind-option-${option.value}`}>
                {option.label}
              </MenuItem>
            ))}
          </RhfTextField>
          <RhfTextField
            control={control}
            name="question"
            label={t('onboarding.onboardingQuestions.question')}
            slotProps={{ htmlInput: { 'data-testid': 'question-form-question' } }}
            required
          />
          <RhfTextField
            control={control}
            name="answer"
            label={t('onboarding.onboardingQuestions.answer')}
            slotProps={{ htmlInput: { 'data-testid': 'question-form-answer' } }}
            multiline
            minRows={5}
            required
          />
          <RhfTextField
            control={control}
            name="tags"
            label={t('onboarding.onboardingQuestions.tags')}
            hint={t('onboarding.onboardingQuestions.tagsHint')}
            slotProps={{ htmlInput: { 'data-testid': 'question-form-tags' } }}
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
            <RhfTextField
              control={control}
              name="sort_order"
              label={t('onboarding.onboardingQuestions.sort')}
              hint={t('onboarding.onboardingQuestions.sortHint')}
              type="number"
              sx={{ width: { sm: 160 } }}
              fullWidth={false}
              slotProps={{ htmlInput: { 'data-testid': 'question-form-sort', min: 0 } }}
            />
            <Controller
              control={control}
              name="is_active"
              render={({ field }) => (
                <FormControlLabel
                  control={
                    <Switch
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      data-testid="question-form-active"
                    />
                  }
                  label={t('onboarding.onboardingQuestions.isActive')}
                />
              )}
            />
          </Stack>
          {error && (
            <Alert severity="error" data-testid="question-form-error">
              {error}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
        <DuncitButton variant="contained" onClick={submit} disabled={saving} data-testid="question-form-save">
          {saving ? t('shell.common.saving') : t('shell.common.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
