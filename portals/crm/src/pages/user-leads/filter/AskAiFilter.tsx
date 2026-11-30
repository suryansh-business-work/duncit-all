import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { fromWaFilter, type WaLeadFilter } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { WaAiFilterForm } from '../../../forms/wa-ai-filter';
import { WA_AI_FILTER, type AiFilter } from '../waLeads.gql';

/** A sentence in, rules out: fills the builder and says what the filter means. */
export default function AskAiFilter({ onFilter }: Readonly<{ onFilter: (filter: WaLeadFilter) => void }>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('WaLeadFilter');
  const [ask, { data }] = useMutation<{ waAiFilter: AiFilter }, { prompt: string }>(WA_AI_FILTER);
  const answer = data?.waAiFilter;

  const submit = (prompt: string) =>
    run('askAi', async () => {
      const res = await ask({ variables: { prompt } });
      if (res.data) onFilter(fromWaFilter(res.data.waAiFilter.filter));
    });

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{t('crmWaLeads.filter.askTitle')}</Typography>
      <WaAiFilterForm busy={saving} onSubmit={({ prompt }) => fireAndForget(submit(prompt), logs.portal.crm, 'WaLeadFilter', 'ask')} />
      {error && <Alert severity="error">{error}</Alert>}
      {!error && answer && !saving && (
        <Alert severity="info" data-testid="wa-ai-filter-answer">
          {answer.explanation} {t('crmWaLeads.filter.matches', { count: answer.matches })}
        </Alert>
      )}
    </Stack>
  );
}
