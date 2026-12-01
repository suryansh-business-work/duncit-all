import { useState } from 'react';
import { fromWaFilter, type WaLeadFilter } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { useWaAction } from '@/features/wa/useWaAction';
import { WaAiFilterForm } from '@/forms/wa-ai-filter';
import { CrmAppAiFilterUserLeadsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';

/** A sentence in, rules out: fills the builder and says what the filter means. */
export function AskAi({ onFilter }: Readonly<{ onFilter: (filter: WaLeadFilter) => void }>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLeadFilter');
  const [answer, setAnswer] = useState<string | null>(null);

  const ask = (prompt: string) =>
    run('ask', async () => {
      setAnswer(null);
      const { waAiFilter } = await gqlRequest(CrmAppAiFilterUserLeadsDocument, { prompt });
      onFilter(fromWaFilter(waAiFilter.filter));
      const matches = t('crmWaLeads.filter.matches', { count: waAiFilter.matches });
      setAnswer(`${waAiFilter.explanation} ${matches}`);
    });

  return (
    <Card title={t('crmWaLeads.filter.askTitle')}>
      <WaAiFilterForm
        busy={busy !== null}
        onSubmit={({ prompt }) =>
          fireAndForget(ask(prompt), logs.crmApp, 'crm-app/WaLeadFilter', 'ask')
        }
      />
      {error ? <StatusBox tone="danger" message={error} testID="wa-ask-error" /> : null}
      {answer ? <StatusBox tone="info" message={answer} testID="wa-ask-answer" /> : null}
    </Card>
  );
}
