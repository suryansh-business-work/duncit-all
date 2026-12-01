import { useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { TOOL_CATEGORIES, UPDATE_SAFETY } from '../../../graphql/operations';
import type { Settings } from '../../../lib/types';
import { useAction } from '../../../lib/useAction';
import SafetyForm from './safety.form';
import { safetyInput, type SafetyValues } from './safety.types';

export default function SafetySettings({ settings }: Readonly<{ settings: Settings }>) {
  const { t } = useTranslation();
  const { act, busy } = useAction();
  const { data } = useQuery<{ workflowToolCategories: { key: string; label: string; count: number }[] }>(TOOL_CATEGORIES);
  const save = async (values: SafetyValues) => {
    await act(UPDATE_SAFETY, { input: safetyInput(values) }, { done: t('workflows.settings.saved'), refetch: ['WorkflowSettings'] });
  };
  return <SafetyForm settings={settings} categories={data?.workflowToolCategories ?? []} busy={busy} onSubmit={save} />;
}
