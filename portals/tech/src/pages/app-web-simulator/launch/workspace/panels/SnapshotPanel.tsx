import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { CodeBlock, EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorSnapshot } from '@duncit/gql-types';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { SIMULATOR_SNAPSHOT } from '../queries';

/** The page as text: every element by role and name. The way to read the picture without seeing it. */
export default function SnapshotPanel({ sessionId }: Readonly<{ sessionId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { busy, run } = useSimulatorAction('SimulatorSnapshot');
  const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null);

  const read = async () => {
    const result = await run('snapshot', () => client.query({ query: SIMULATOR_SNAPSHOT, variables: { session_id: sessionId }, fetchPolicy: 'network-only' }));
    if (result?.data) setSnapshot(result.data.simulatorSnapshot);
  };

  return (
    <Stack spacing={1.5}>
      <DuncitButton variant="outlined" loading={busy} onClick={read} sx={{ alignSelf: 'flex-start' }}>
        {t('simulator.snapshot.read')}
      </DuncitButton>
      {snapshot ? (
        <Stack spacing={1} role="status">
          <Typography variant="subtitle2" sx={{ wordBreak: 'break-word' }}>
            {snapshot.title || snapshot.url}
          </Typography>
          {snapshot.truncated && <Alert severity="info">{t('simulator.snapshot.truncated')}</Alert>}
          <CodeBlock code={snapshot.snapshot} />
        </Stack>
      ) : (
        <EmptyState compact title={t('simulator.snapshot.emptyTitle')} body={t('simulator.snapshot.emptyBody')} />
      )}
    </Stack>
  );
}
