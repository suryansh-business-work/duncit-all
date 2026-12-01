import { useTranslation } from '@duncit/shell';
import { UPDATE_SETTINGS } from '../../../graphql/operations';
import type { Settings } from '../../../lib/types';
import { useAction } from '../../../lib/useAction';
import GeneralForm from './general.form';
import type { GeneralValues } from './general.types';

export default function GeneralSettings({ settings }: Readonly<{ settings: Settings }>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const save = async (input: GeneralValues) => {
    await act(UPDATE_SETTINGS, { input }, { done: t('workflows.settings.saved'), refetch: ['WorkflowSettings'] });
  };
  return <GeneralForm settings={settings} busy={busy} onSubmit={save} />;
}
