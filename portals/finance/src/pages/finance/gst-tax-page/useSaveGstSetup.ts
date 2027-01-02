import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { GstSetupInput } from '@duncit/gql-types';
import { GST_SETUP, UPDATE_GST_SETUP, type UpdateGstSetupData, type UpdateGstSetupVars } from './queries';

/**
 * Saves one section of the GST setup; the server changes only what is sent.
 * GstSetup has no id to normalise on, so the page re-reads what was stored.
 */
export function useSaveGstSetup() {
  const { t } = useTranslation();
  const [save, { loading: busy }] = useMutation<UpdateGstSetupData, UpdateGstSetupVars>(UPDATE_GST_SETUP, {
    refetchQueries: [{ query: GST_SETUP }],
    awaitRefetchQueries: true,
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submit = async (input: GstSetupInput) => {
    setErrorMessage(null);
    try {
      await save({ variables: { input } });
      notifySuccess(t('finance.gstSetup.saved'));
    } catch (error) {
      setErrorMessage(parseApiError(error));
      logs.portal.finance.warn('GstTaxPage', 'save', { error });
    }
  };

  return { busy, errorMessage, submit };
}
