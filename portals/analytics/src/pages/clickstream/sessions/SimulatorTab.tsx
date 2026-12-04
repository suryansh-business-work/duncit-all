import { useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { ClickstreamFilterInput, ClickstreamSimulatorScenario, ClickstreamTestCase } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import { downloadTextFile } from '@duncit/utils';
import { fileStamp } from '../common/format';
import { failLoudly, reportFailure } from '../common/notify';
import QueryState from '../common/QueryState';
import SessionsTable from '../common/SessionsTable';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { CLICKSTREAM_SIMULATOR_STATUS, COMPARE_SESSION, EXPORT_SESSION_REPORT, GENERATE_TEST_CASE, REPLICATE_SESSION, REPRODUCE_ERROR } from './queries';
import { ScenarioCard, TestCaseCard } from './SimulatorResults';
import { run } from '../common/run';

interface Props {
  filter: ClickstreamFilterInput;
  canExport: boolean;
}

/**
 * Simulator Reconstruction: a recorded session rebuilt as a STAGING scenario
 * on a test account (never the member's), its last error reproduced, today's
 * app compared with it, a test case drafted, or a sanitized report downloaded.
 */
export default function SimulatorTab({ filter, canExport }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const status = useQuery(CLICKSTREAM_SIMULATOR_STATUS);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ClickstreamSimulatorScenario | null>(null);
  const [testCase, setTestCase] = useState<ClickstreamTestCase | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const [replicate] = useMutation(REPLICATE_SESSION);
  const [reproduce] = useMutation(REPRODUCE_ERROR);
  const [compare] = useMutation(COMPARE_SESSION);
  const sim = status.data?.getClickstreamSimulatorStatus;
  const stopped = !sim || sim.emergency_stop || !sim.reconstruction_enabled;

  const runScenario = async (key: string, run: () => Promise<ClickstreamSimulatorScenario | undefined>) => {
    setBusy(key);
    try {
      const made = await run();
      if (made) setScenario(made);
    } catch (error) {
      reportFailure(t)(error);
    } finally {
      setBusy(null);
    }
  };
  const variables = { session_id: sessionId ?? '' };
  const generate = async () => {
    setBusy('test');
    try {
      const { data } = await client.query({ query: GENERATE_TEST_CASE, variables, fetchPolicy: 'network-only' });
      if (data) setTestCase(data.generateClickstreamTestCase);
    } catch (error) {
      reportFailure(t)(error);
    } finally {
      setBusy(null);
    }
  };
  const exportReport = () =>
    ask({
      title: t('analytics.clickstream.simulator.reportReasonTitle'),
      confirmLabel: t('analytics.clickstream.export.download'),
      onReason: async (reason) => {
        const { data } = await client.query({ query: EXPORT_SESSION_REPORT, variables: { ...variables, reason }, fetchPolicy: 'network-only' }).catch(failLoudly(t));
        if (data) downloadTextFile(data.exportClickstreamSessionReport, `clickstream-session-${sessionId}-${fileStamp()}.json`, 'application/json');
      },
    });

  const actions = [
    { key: 'replicate', label: 'analytics.clickstream.simulator.replicate', run: () => runScenario('replicate', async () => (await replicate({ variables })).data?.replicateClickstreamSession) },
    { key: 'reproduce', label: 'analytics.clickstream.simulator.reproduce', run: () => runScenario('reproduce', async () => (await reproduce({ variables })).data?.reproduceClickstreamError) },
    { key: 'compare', label: 'analytics.clickstream.simulator.compare', run: () => runScenario('compare', async () => (await compare({ variables })).data?.compareClickstreamSession) },
  ];

  return (
    <Stack spacing={2} data-testid="clickstream-simulator">
      <QueryState loading={status.loading && !sim} error={status.error} testId="clickstream-simulator-status">
        {sim && (
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Chip label={t('analytics.clickstream.simulator.environment', { vars: { environment: sim.environment } })} />
            <Chip variant="outlined" label={t('analytics.clickstream.simulator.capacity', { vars: { used: sim.sessions_in_use, max: sim.max_sessions } })} />
            {sim.emergency_stop && <Chip color="error" label={t('analytics.clickstream.simulator.emergencyStop')} data-testid="clickstream-simulator-stopped" />}
            {!sim.reconstruction_enabled && <Chip color="warning" label={t('analytics.clickstream.simulator.reconstructionOff')} />}
            {!sim.test_generation_enabled && <Chip color="warning" label={t('analytics.clickstream.simulator.testGenerationOff')} />}
          </Stack>
        )}
      </QueryState>
      {sessionId ? (
        <SectionCard title={t('analytics.clickstream.simulator.session', { vars: { id: sessionId } })} action={<DuncitButton size="small" onClick={() => setSessionId(null)}>{t('analytics.clickstream.simulator.pickAnother')}</DuncitButton>}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ flexWrap: 'wrap' }}>
            {actions.map((action) => (
              <DuncitButton key={action.key} variant="outlined" disabled={stopped || busy !== null} loading={busy === action.key} onClick={() => run(action.run(), 'SimulatorTab')} data-testid={`clickstream-simulator-${action.key}`}>
                {t(action.label)}
              </DuncitButton>
            ))}
            <DuncitButton variant="outlined" disabled={!sim?.test_generation_enabled || busy !== null} loading={busy === 'test'} onClick={() => run(generate(), 'SimulatorTab')} data-testid="clickstream-simulator-test">
              {t('analytics.clickstream.simulator.generate')}
            </DuncitButton>
            {canExport && (
              <DuncitButton variant="outlined" disabled={busy !== null} onClick={exportReport} data-testid="clickstream-simulator-report">
                {t('analytics.clickstream.simulator.report')}
              </DuncitButton>
            )}
          </Stack>
        </SectionCard>
      ) : (
        <>
          <Alert severity="info">{t('analytics.clickstream.simulator.pickHint')}</Alert>
          <SessionsTable tableId="clickstream-simulator-sessions" filter={filter} toggles={['has_errors', 'has_replay']} onPick={(row) => setSessionId(row.session_id)} />
        </>
      )}
      {scenario && <ScenarioCard scenario={scenario} />}
      {testCase && <TestCaseCard testCase={testCase} />}
      {dialog}
    </Stack>
  );
}
