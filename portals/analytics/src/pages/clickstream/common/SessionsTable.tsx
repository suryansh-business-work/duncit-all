import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { FormControlLabel, Stack, Switch } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { withScreenSearch } from './paged';
import { CLICKSTREAM_SESSIONS_PAGE, sessionColumns, type ClickstreamSessionRow } from './sessions';

export type SessionFlag = 'has_replay' | 'has_errors' | 'has_frustration' | 'has_recording';

const FLAG_LABEL: Record<SessionFlag, string> = {
  has_replay: 'analytics.clickstream.sessions.flagReplay',
  has_errors: 'analytics.clickstream.sessions.flagErrors',
  has_frustration: 'analytics.clickstream.sessions.flagFrustration',
  has_recording: 'analytics.clickstream.sessions.flagRecording',
};

interface Props {
  tableId: string;
  filter: ClickstreamFilterInput;
  /** Flags the person can switch on and off above the table. */
  toggles?: readonly SessionFlag[];
  /** Flags always on (the Error Sessions tab). */
  fixedFlags?: Partial<Record<SessionFlag, boolean>>;
  onPick?: (row: ClickstreamSessionRow) => void;
}

/** Sessions of the period, a page at a time, narrowed by what they contain. */
export default function SessionsTable({ tableId, filter, toggles = [], fixedFlags, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const [flags, setFlags] = useState<Partial<Record<SessionFlag, boolean>>>({});
  const columns = useMemo(() => sessionColumns(t, formatDateTime), [t, formatDateTime]);
  // Callers pass the fixed flags as a literal; compare them by value so a re-render does not read the table again.
  const fixedKey = JSON.stringify(fixedFlags ?? {});
  const extra = useMemo(() => {
    const on: Partial<Record<SessionFlag, boolean>> = { ...flags, ...(JSON.parse(fixedKey) as Partial<Record<SessionFlag, boolean>>) };
    return Object.fromEntries(Object.entries(on).filter(([, value]) => value));
  }, [flags, fixedKey]);
  const fetchRows = useApolloTableFetch<ClickstreamSessionRow>(
    client,
    CLICKSTREAM_SESSIONS_PAGE,
    'listClickstreamSessions',
    { buildVariables: (q) => ({ ...withScreenSearch(filter)(q), ...extra }) },
    [filter, extra]
  );
  return (
    <Stack spacing={1.5}>
      {toggles.length > 0 && (
        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }}>
          {toggles.map((flag) => (
            <FormControlLabel
              key={flag}
              control={
                <Switch
                  checked={Boolean(flags[flag])}
                  onChange={(event) => setFlags((current) => ({ ...current, [flag]: event.target.checked }))}
                  data-testid={`${tableId}-flag-${flag}`}
                />
              }
              label={t(FLAG_LABEL[flag])}
            />
          ))}
        </Stack>
      )}
      <DuncitTable
        tableId={tableId}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={(row) => row.session_id}
        onRowClick={onPick}
        searchPlaceholder={t('analytics.clickstream.filter.screenSearch')}
        emptyText={t('analytics.clickstream.state.empty')}
        ariaLabel={t('analytics.clickstream.sessions.listLabel')}
      />
    </Stack>
  );
}
