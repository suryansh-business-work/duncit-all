import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { DetailsDrawer } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { SAVE_TELEPHONY_APP, TELEPHONY_APPS, type AppRow } from '../queries';
import AppForm from './app-form.form';
import { toAppInput, type AppFormValues } from './app-form.types';

interface Props {
  app: AppRow | null;
  baseUrl: string;
  onClose: () => void;
}

function AppFormBody({ app, baseUrl, onClose }: Readonly<Props & { app: AppRow }>) {
  const { t } = useTranslation();
  const [serverError, setServerError] = useState('');
  const [save, saveState] = useMutation(SAVE_TELEPHONY_APP, { refetchQueries: [TELEPHONY_APPS] });

  const submit = async (values: AppFormValues) => {
    setServerError('');
    try {
      await save({ variables: { input: toAppInput(app, values) } });
      notifySuccess(t('tech.environment.vobiz.form.saved', { vars: { name: values.name } }));
      onClose();
    } catch (error) {
      setServerError(parseApiError(error));
    }
  };

  return <AppForm app={app} baseUrl={baseUrl} saving={saveState.loading} serverError={serverError} onSubmit={submit} />;
}

/** The Edit drawer. A purpose not saved yet is created by its first Save. */
export default function AppFormDrawer({ app, baseUrl, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <DetailsDrawer open={Boolean(app)} title={t('tech.environment.vobiz.form.title')} subtitle={app?.label} closeLabel={t('shell.common.close')} onClose={onClose}>
      {app ? <AppFormBody key={app.id ?? app.purpose} app={app} baseUrl={baseUrl} onClose={onClose} /> : null}
    </DetailsDrawer>
  );
}
