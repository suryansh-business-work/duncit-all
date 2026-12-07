import { useRef, useState } from 'react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { createLogger } from '@duncit/logs';
import { CREATE_ONBOARDING_QUESTION, DELETE_ONBOARDING_QUESTION, UPDATE_ONBOARDING_QUESTION } from './queries';
import type { OnboardingQuestionRow } from './question-kinds';
import { emptyQuestionForm, toQuestionForm, toQuestionInput, type OnboardingQuestionFormValues } from './question-form';

const logger = createLogger('portal');

/**
 * What a failed save or delete tells the user. The server's field-level reasons
 * ("Answer is required") when it refused the input — the form catches those
 * first, so they mostly come from an edit the form could not see — and
 * otherwise this page's own localized sentence, never a raw transport message.
 */
const messageOf = (cause: unknown, fallback: string): string => {
  if (!CombinedGraphQLErrors.is(cause)) return fallback;
  const reasons = cause.errors.flatMap(({ extensions }) => {
    const listed = extensions?.errors;
    return Array.isArray(listed) ? listed.filter((reason): reason is string => typeof reason === 'string') : [];
  });
  return reasons.length ? reasons.join(' ') : fallback;
};

/** Create, edit and delete wiring for the Onboarding Questions page. */
export function useQuestionCrud() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const refetchRef = useRef<(() => void) | null>(null);
  const [values, setValues] = useState<OnboardingQuestionFormValues>(emptyQuestionForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createQuestion, createState] = useMutation(CREATE_ONBOARDING_QUESTION);
  const [updateQuestion, updateState] = useMutation(UPDATE_ONBOARDING_QUESTION);
  const [deleteQuestion] = useMutation(DELETE_ONBOARDING_QUESTION);

  const openNew = () => {
    setEditingId(null);
    setValues(emptyQuestionForm());
    setError(null);
    setOpen(true);
  };

  const openEdit = (row: OnboardingQuestionRow) => {
    setEditingId(row.id);
    setValues(toQuestionForm(row));
    setError(null);
    setOpen(true);
  };

  const submit = async (next: OnboardingQuestionFormValues) => {
    setError(null);
    const input = toQuestionInput(next);
    try {
      if (editingId) await updateQuestion({ variables: { id: editingId, input } });
      else await createQuestion({ variables: { input } });
      setOpen(false);
      notifySuccess(editingId ? t('onboarding.onboardingQuestions.updated') : t('onboarding.onboardingQuestions.created'));
      refetchRef.current?.();
    } catch (cause) {
      logger.warn('onboarding-questions', 'save', { error: cause, msg: 'Saving an onboarding question failed' });
      setError(messageOf(cause, t('onboarding.onboardingQuestions.saveFailed')));
    }
  };

  const remove = async (row: OnboardingQuestionRow) => {
    const confirmed = await confirm({
      title: t('onboarding.onboardingQuestions.deleteTitle'),
      message: t('onboarding.onboardingQuestions.deleteBody'),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deleteQuestion({ variables: { id: row.id } });
      notifySuccess(t('onboarding.onboardingQuestions.deleted'));
      refetchRef.current?.();
    } catch (cause) {
      logger.warn('onboarding-questions', 'delete', { error: cause, msg: 'Deleting an onboarding question failed' });
      notifyError(messageOf(cause, t('onboarding.onboardingQuestions.deleteFailed')));
    }
  };

  return {
    refetchRef,
    values,
    open,
    error,
    saving: createState.loading || updateState.loading,
    editing: editingId !== null,
    close: () => setOpen(false),
    openNew,
    openEdit,
    submit,
    remove,
  };
}
