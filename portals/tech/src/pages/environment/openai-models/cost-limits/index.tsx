import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { UPDATE_OPENAI_MODEL_LIMITS, type CatalogView } from '../queries';
import CostLimitsForm from './cost-limits.form';
import { toCostLimits, type CostLimitsValues } from './cost-limits.types';

interface Props {
  catalog: CatalogView;
  onSaved: () => void;
}

/** The cost warnings of the model catalogue, set by the person who pays for it. */
export function CostLimitsCard({ catalog, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [save, { loading }] = useMutation(UPDATE_OPENAI_MODEL_LIMITS);
  const { high_input_per_1m, high_output_per_1m, shutdown_warn_days } = catalog;
  // Keyed on the numbers: a refetch that changed nothing must not reset what is being typed.
  const values = useMemo(() => toCostLimits({ high_input_per_1m, high_output_per_1m, shutdown_warn_days }), [high_input_per_1m, high_output_per_1m, shutdown_warn_days]);

  const submit = async (input: CostLimitsValues) => {
    try {
      await save({ variables: { input } });
      notifySuccess(t('tech.openAiModels.limits.saved'));
      onSaved();
    } catch (error) {
      notifyError(parseApiError(error, t('tech.openAiModels.saveFailed')));
    }
  };

  return (
    <Card variant="outlined" component="section" aria-labelledby="openai-limits-title">
      <CardContent>
        <Stack spacing={2}>
          <Stack>
            <Typography id="openai-limits-title" variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
              {t('tech.openAiModels.limits.title')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('tech.openAiModels.limits.subtitle')}
            </Typography>
          </Stack>
          <CostLimitsForm values={values} saving={loading} onSubmit={submit} />
        </Stack>
      </CardContent>
    </Card>
  );
}
