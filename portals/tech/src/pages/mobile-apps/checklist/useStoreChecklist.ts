import { useMutation, useQuery } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildApp, AppBuildPlatform } from '../../app-builds/queries';
import { RECORD_STORE_DECLARATION, STORE_CHECKLIST } from './queries';

export type DeclarationKey = 'CONTENT_RATING' | 'DATA_SAFETY' | 'AD_ID';

/** The pre-flight check, read fresh each time it opens, and the Play declarations a person records from it. */
export function useStoreChecklist(app: AppBuildApp, platform: AppBuildPlatform) {
  const { t } = useTranslation();
  const query = useQuery(STORE_CHECKLIST, { variables: { app, platform }, fetchPolicy: 'network-only' });
  const [record, recording] = useMutation(RECORD_STORE_DECLARATION);

  const declare = async (key: DeclarationKey, done: boolean, adId?: 'USES' | 'NONE') => {
    try {
      // The answer is the fresh checklist, so the list and the release button follow at once.
      await record({ variables: { app, key, done, ad_id: adId ?? null }, update: (cache, { data }) => {
        if (data) cache.writeQuery({ query: STORE_CHECKLIST, variables: { app, platform }, data: { storeChecklist: data.recordStoreDeclaration } });
      } });
      notifySuccess(t('techMobile.declarationSaved'));
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return {
    checklist: query.data?.storeChecklist ?? null,
    error: query.error,
    loading: query.loading,
    recording: recording.loading,
    declare,
    recheck: () => query.refetch(),
  };
}
