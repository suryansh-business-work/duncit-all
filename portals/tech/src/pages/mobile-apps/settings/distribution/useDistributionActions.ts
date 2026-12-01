import { useMutation } from '@apollo/client/react';
import type { DocumentNode } from '@apollo/client';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../../../app-builds/queries';
import {
  CHECK_MOBILE_VISIBILITY,
  CONFIRM_MOBILE_DISTRIBUTION,
  MOBILE_APPS,
  UPDATE_MOBILE_DISTRIBUTION,
  type MobileApp,
} from '../../queries';
import type { DistributionValues } from './distribution.types';

const useAction = (document: DocumentNode) => useMutation(document, { refetchQueries: [MOBILE_APPS] });

/** Save, confirm and check one platform's private distribution, each followed by a fresh read. */
export function useDistributionActions(app: MobileApp, platform: AppBuildPlatform, refetch: () => Promise<unknown>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [update, updating] = useAction(UPDATE_MOBILE_DISTRIBUTION);
  const [confirmSetup, confirming] = useAction(CONFIRM_MOBILE_DISTRIBUTION);
  const [check, checking] = useAction(CHECK_MOBILE_VISIBILITY);
  const scope = { app: app.app, platform };

  const run = async (action: () => Promise<unknown>, doneKey: string) => {
    try {
      await action();
      notifySuccess(t(doneKey));
    } catch (err) {
      notifyError(parseApiError(err));
    }
    // Also after a refusal: the public-page check it made is worth showing.
    await refetch();
  };

  return {
    busy: { saving: updating.loading, confirming: confirming.loading, checking: checking.loading },
    onSave: (values: DistributionValues) => run(() => update({ variables: { ...scope, input: values } }), 'techMobile.distributionSaved'),
    onCheck: () => run(() => check({ variables: scope }), 'techMobile.visibilityChecked'),
    onConfirm: async () => {
      const ok = await confirm({
        title: t('techMobile.confirmTitle'),
        message: t(platform === 'ANDROID' ? 'techMobile.confirmGoogle' : 'techMobile.confirmApple'),
        confirmLabel: t('techMobile.confirmAction'),
      });
      if (ok) await run(() => confirmSetup({ variables: { ...scope, note: '' } }), 'techMobile.distributionConfirmed');
    },
  };
}
