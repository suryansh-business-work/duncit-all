import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { AskDuncitUserAccessForm, userAccessInput, userAccessValues, type AskDuncitUserAccessValues } from '../../../forms/ask-duncit-user-access';
import { RESET_ASK_DUNCIT_USER_ACCESS, UPDATE_ASK_DUNCIT_USER_ACCESS } from '../shared/accessQueries';
import type { UserRow } from '../shared/accessTypes';
import { featureCopy } from '../shared/featureCopy';
import { ASK_DUNCIT_TOOL_CATEGORIES } from '../shared/queries';
import { FEATURE_KEYS } from '../shared/types';
import { useCanControl } from '../shared/useCanControl';

interface Props {
  user: UserRow;
  onChanged: () => void;
}

/** Saves one person's access, or puts them back to their role. */
export default function UserAccessPanel({ user, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const canControl = useCanControl();
  const confirm = useConfirm();
  const categories = useQuery<{ askDuncitToolCategories: Array<{ key: string; label: string }> }>(ASK_DUNCIT_TOOL_CATEGORIES, { fetchPolicy: 'cache-first' });
  const [save, saving] = useMutation(UPDATE_ASK_DUNCIT_USER_ACCESS);
  const [reset, resetting] = useMutation(RESET_ASK_DUNCIT_USER_ACCESS);
  const initialValues = useMemo(() => userAccessValues(user), [user]);
  const featureLabels = useMemo(() => {
    const copy = featureCopy(t);
    return FEATURE_KEYS.map((key) => ({ key, label: copy[key].label }));
  }, [t]);

  const onSubmit = async (values: AskDuncitUserAccessValues) => {
    try {
      await save({ variables: { userId: user.user_id, input: userAccessInput(values) } });
      notifySuccess(t('ai.askDuncit.saved'));
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error) || t('ai.askDuncit.saveFailed'));
    }
  };
  const onReset = async () => {
    const ok = await confirm({ title: t('ai.askDuncit.users.resetTitle', { vars: { name: user.user_name || user.user_id } }), message: t('ai.askDuncit.users.resetText'), destructive: true, confirmLabel: t('ai.askDuncit.users.reset') });
    if (!ok) return;
    try {
      await reset({ variables: { userId: user.user_id } });
      notifySuccess(t('ai.askDuncit.saved'));
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error) || t('ai.askDuncit.saveFailed'));
    }
  };

  return (
    <>
      {!canControl && <Alert severity="info">{t('ai.askDuncit.readOnlyControl')}</Alert>}
      <AskDuncitUserAccessForm
        initialValues={initialValues}
        categories={categories.data?.askDuncitToolCategories ?? []}
        featureLabels={featureLabels}
        disabled={!canControl}
        submitting={saving.loading || resetting.loading}
        onSubmit={onSubmit}
        onReset={() => { onReset().catch(() => undefined); }}
      />
    </>
  );
}
