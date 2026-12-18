import { useMutation, useQuery } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { attempt, useStrategicTranslation } from '@duncit/strategic-network';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { STRATEGIC_SETTINGS, UPDATE_STRATEGIC_SETTINGS, type Weights } from '../queries';
import { toWeightsForm, toWeightsInput, WeightsForm, type WeightsFormValues } from '../weights-form';

/** The compatibility weights every next scoring uses. */
export default function WeightsDrawer({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useStrategicTranslation();
  // Read fresh each time: an older copy would save over somebody else's change.
  const { data, loading, error } = useQuery<{ strategicSettings: Weights }>(STRATEGIC_SETTINGS, { fetchPolicy: 'network-only' });
  const [update] = useMutation(UPDATE_STRATEGIC_SETTINGS);

  const save = async (values: WeightsFormValues) => {
    if (!(await attempt(() => update({ variables: { input: toWeightsInput(values) } })))) return;
    notifySuccess(t('strategic.weights.saved'));
    onClose();
  };

  return (
    <DetailsDrawer open title={t('strategic.weights.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        {data ? <WeightsForm initialValues={toWeightsForm(data.strategicSettings)} onSubmit={save} /> : null}
      </QueryGuard>
    </DetailsDrawer>
  );
}
