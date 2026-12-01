import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import { FormActionsRow, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { withCurrent, type Option } from '../../studio/options';
import { SCENARIO_DRAFT } from '../queries';
import { fromSessionSchema, type FromSessionForm } from './fromSession.types';

interface Props {
  sessions: readonly Option[];
  initial: string;
  onSubmit: (sessionId: string) => void;
  onCancel: () => void;
}

/** What the session gives a scenario: how many steps, and how much could not become one. */
function DraftPreview({ sessionId }: Readonly<{ sessionId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(SCENARIO_DRAFT, { variables: { session_id: sessionId }, skip: sessionId === '', fetchPolicy: 'network-only' });
  if (sessionId === '') return null;
  const draft = data?.simulatorScenarioDraft;
  return (
    <Grid size={12}>
      <QueryGuard loading={loading} error={error} notFound={!draft}>
        {draft && (
          <Alert severity={draft.steps.length > 0 ? 'info' : 'warning'}>
            {t('simulatorStudio.fromSession.preview', {
              vars: { steps: draft.steps.length, variables: draft.variables.length, skipped: draft.skipped },
            })}
          </Alert>
        )}
      </QueryGuard>
    </Grid>
  );
}

export default function FromSessionFormBody({ sessions, initial, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => fromSessionSchema({ sessionRequired: t('simulatorStudio.fromSession.required') }), [t]);
  const { control, handleSubmit } = useForm<FromSessionForm>({ resolver: zodResolver(schema), defaultValues: { session_id: initial } });
  const sessionId = useWatch({ control, name: 'session_id' });
  const options = useMemo(() => withCurrent(sessions, initial), [sessions, initial]);
  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit((values) => onSubmit(values.session_id))}>
      <Grid size={12}>
        <RhfSelect
          control={control}
          name="session_id"
          label={t('simulatorStudio.fromSession.session')}
          hint={t('simulatorStudio.fromSession.hint')}
          options={options}
        />
      </Grid>
      <DraftPreview sessionId={sessionId} />
      <FormActionsRow
        submitLabel={t('simulatorStudio.fromSession.start')}
        secondaryAction={<DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>}
      />
    </Grid>
  );
}
