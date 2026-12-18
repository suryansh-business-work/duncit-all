import { useMemo, useRef, useState } from 'react';
import { Typography } from '@mui/material';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import { useApolloClient } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useStrategicTranslation } from '@duncit/strategic-network';
import type { StrategicType } from '@duncit/gql-types';
import { STRATEGIC_ANCHORS_TABLE, type AnchorRow } from '../queries';
import { RESEARCH_LIMITS } from '../research-form';
import { anchorColumns } from './anchorColumns';
import ResearchDialog from './ResearchDialog';

const SEARCH_KEY: Readonly<Record<StrategicType, string>> = {
  HOST: 'strategic.anchors.searchHost',
  VENUE: 'strategic.anchors.searchVenue',
  COMMUNITY: 'strategic.anchors.searchCommunity',
};
const rowId = (row: AnchorRow) => row.id;

interface Props {
  type: StrategicType;
  label: string;
  onOpen: (id: string) => void;
}

/** The onboarded hosts, venues or communities to research around: one from its menu, several from the tick boxes. */
export default function AnchorsTable({ type, label, onOpen }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const client = useApolloClient();
  const [ticked, setTicked] = useState<AnchorRow[]>([]);
  const [researching, setResearching] = useState<AnchorRow[]>([]);
  const reload = useRef<(() => void) | null>(null);
  const clearTicks = useRef<(() => void) | null>(null);
  const fetchRows = useApolloTableFetch<AnchorRow>(client, STRATEGIC_ANCHORS_TABLE, 'strategicAnchorsTable', { extraVariables: { type } }, [type]);
  const columns = useMemo(() => anchorColumns(t, { onOpen, onResearch: setResearching }), [t, onOpen]);
  const selection = useMemo(() => ({ onChange: setTicked, clearRef: clearTicks }), []);
  const tooMany = ticked.length > RESEARCH_LIMITS.anchors;

  const started = (ids: string[]) => {
    setResearching([]);
    clearTicks.current?.();
    // One centre opens on its live progress; several stay on the list, where each shows as researching.
    if (ids.length === 1) onOpen(ids[0]);
    else reload.current?.();
  };

  const toolbar =
    ticked.length > 0 ? (
      <>
        {tooMany ? (
          <Typography variant="body2" role="status">
            {t('strategic.anchors.tooMany', { vars: { max: RESEARCH_LIMITS.anchors } })}
          </Typography>
        ) : null}
        <DuncitButton variant="contained" size="small" startIcon={<TravelExploreIcon />} disabled={tooMany} onClick={() => setResearching(ticked)} data-testid="anchors-research">
          {t('strategic.anchors.startFor', { count: ticked.length })}
        </DuncitButton>
      </>
    ) : undefined;

  return (
    <>
      <DuncitTable<AnchorRow>
        tableId={`onboarding.strategic-anchors.${type}`}
        ariaLabel={label}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowId}
        onRowClick={(row) => onOpen(row.id)}
        selection={selection}
        toolbarActions={toolbar}
        emptyText={t('strategic.anchors.empty')}
        searchPlaceholder={t(SEARCH_KEY[type])}
        defaultSort={{ field: 'name', dir: 'asc' }}
        refetchRef={reload}
      />
      {researching.length > 0 ? <ResearchDialog anchors={researching} onClose={() => setResearching([])} onStarted={started} /> : null}
    </>
  );
}
