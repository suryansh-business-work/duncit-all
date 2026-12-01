import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { QuerySimulatorSessionsTableArgs } from '@duncit/gql-types';
import { QueryGuard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import FormDialog from '../../studio/FormDialog';
import { DRAFT_SESSIONS } from '../queries';
import { FromSessionFormBody } from '.';

/** The newest sessions; an older one is reached by its own link. */
const NEWEST: QuerySimulatorSessionsTableArgs = { query: { page: 1, page_size: 50, sort_by: 'created_at', sort_dir: 'desc' } };

interface Props {
  /** The session the page was opened for; empty to choose one. */
  sessionId: string;
  onClose: () => void;
  onPick: (sessionId: string) => void;
}

/** Starts a scenario from what somebody did by hand in a session. */
export default function FromSessionDialog({ sessionId, onClose, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(DRAFT_SESSIONS, { variables: NEWEST, fetchPolicy: 'network-only' });
  const sessions = useMemo(
    () =>
      (data?.simulatorSessionsTable.rows ?? []).map((row) => ({
        value: row.id,
        label: t('simulatorStudio.fromSession.option', {
          vars: { application: row.application_name, device: row.device_name, time: formatDateTime(row.created_at) },
        }),
      })),
    [data, t],
  );
  return (
    <FormDialog title={t('simulatorStudio.fromSession.title')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={error}>
        <FromSessionFormBody sessions={sessions} initial={sessionId} onSubmit={onPick} onCancel={onClose} />
      </QueryGuard>
    </FormDialog>
  );
}
