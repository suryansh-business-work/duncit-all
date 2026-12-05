import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { toSaveAisensyNumberInput, type AisensyNumberFormValues } from '../../../../forms/aisensy-number';
import { AGENTS_CHECK_AISENSY_NUMBER, AGENTS_REMOVE_AISENSY_NUMBER, AGENTS_SAVE_AISENSY_NUMBER, type CheckResult } from '../../queries';

/**
 * Save, remove and check AiSensy numbers. Each says how it went; a change reads the numbers again
 * (`onChanged`). Each returns true when it worked, so the dialog that started it can close.
 */
export function useAisensyActions(onChanged: () => void) {
  const { t } = useTranslation();
  const [saveMutation, { loading: saving }] = useMutation(AGENTS_SAVE_AISENSY_NUMBER);
  const [removeMutation, { loading: removing }] = useMutation(AGENTS_REMOVE_AISENSY_NUMBER);
  const [checkMutation, { loading: checking }] = useMutation(AGENTS_CHECK_AISENSY_NUMBER);
  const [checked, setChecked] = useState<CheckResult | null>(null);

  const save = useCallback(
    async (values: AisensyNumberFormValues, key: string | null): Promise<boolean> => {
      try {
        await saveMutation({ variables: { input: toSaveAisensyNumberInput(values, key) } });
        notifySuccess(t('agents.whatsappBots.aisensy.saved'));
        onChanged();
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.aisensy.saveFailed')));
        return false;
      }
    },
    [saveMutation, onChanged, t],
  );

  const remove = useCallback(
    async (key: string): Promise<boolean> => {
      try {
        await removeMutation({ variables: { key } });
        notifySuccess(t('agents.whatsappBots.aisensy.removed'));
        onChanged();
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.aisensy.removeFailed')));
        return false;
      }
    },
    [removeMutation, onChanged, t],
  );

  /** Ask AiSensy what the number is; the answer opens in a dialog, and the phone it reports is kept on the row. */
  const check = useCallback(
    async (key: string): Promise<void> => {
      try {
        const result = await checkMutation({ variables: { key } });
        setChecked(result.data?.checkAisensyNumber ?? null);
        onChanged();
      } catch (error) {
        notifyError(parseApiError(error, t('agents.whatsappBots.aisensy.checkFailed')));
      }
    },
    [checkMutation, onChanged, t],
  );

  const clearCheck = useCallback(() => setChecked(null), []);

  return { save, saving, remove, removing, check, checking, checked, clearCheck };
}
