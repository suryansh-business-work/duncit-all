import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, tableQueryToGql, useApolloTableFetch, type TableQuerySnapshot } from '@duncit/table';
import type { StrategicType } from '@duncit/gql-types';
import { STRATEGIC_TYPES } from '@duncit/utils';
import AnchorCard from '../anchor/AnchorCard';
import HistorySelect from '../anchor/HistorySelect';
import ResearchProgress from '../anchor/ResearchProgress';
import { useResearchJob } from '../anchor/useResearchJob';
import ContactDrawer, { type ContactActions } from '../drawers/ContactDrawer';
import ScoreDrawer from '../drawers/ScoreDrawer';
import { useTranslation } from '../i18n';
import NetworkMap from '../map/NetworkMap';
import { STRATEGIC_MAP_NETWORK, STRATEGIC_RESULTS_TABLE } from '../queries';
import ExportMenu from '../results/ExportMenu';
import { resultColumns } from '../results/resultColumns';
import SelectedCard from '../results/SelectedCard';
import TypeFilter from '../results/TypeFilter';
import type { Entity, MapNetwork, Result } from '../types';
import { useNetworkActions } from './useNetworkActions';

export interface NetworkOptions {
  /** Keeps this table's columns apart from another screen's. */
  tableId: string;
  /** A portal's own call, WhatsApp and email buttons, shown on an open contact. */
  contactActions?: ContactActions;
  /** Makes another partner the centre. Left out, partners link to Strategic Onboarding instead. */
  onAnchor?: (id: string) => void;
  /** Extra buttons beside Refresh. */
  toolbar?: ReactNode;
  /** Turns on the tick boxes; gets the ticked partners and draws what to do with them. */
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
}

const rowId = (row: Result) => row.entity.id;

interface Props extends NetworkOptions {
  anchor: Entity;
  /** Reads the centre again after something changed. */
  onAnchorChanged: () => void;
}

/** One centre and everything around it. The map and the table show the same matches: a filter or a pick on one is on both. */
export default function NetworkWorkspace({ anchor, onAnchorChanged, tableId, contactActions, onAnchor, toolbar, bulkActions }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const selectedColor = useTheme().palette.action.selected;
  const [types, setTypes] = useState<StrategicType[]>([...STRATEGIC_TYPES]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [scoresId, setScoresId] = useState<string | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot | null>(null);
  const reloadTable = useRef<(() => void) | null>(null);
  const clearTicks = useRef<(() => void) | null>(null);

  // The map asks for the table's matches: same search, same filters, every page.
  const filter = useMemo(() => {
    if (!snapshot) return null;
    const { search, filters } = tableQueryToGql(snapshot.query).query;
    return { search, filters };
  }, [snapshot]);
  const scope = { anchor_id: anchor.id, job_id: jobId, query: filter };
  const { data: mapData, refetch: refetchMap } = useQuery<{ strategicMapNetwork: MapNetwork }>(STRATEGIC_MAP_NETWORK, { variables: scope, skip: !filter, fetchPolicy: 'cache-and-network' });

  const reload = useCallback(() => {
    reloadTable.current?.();
    // A failed read keeps the last pins; the table reports the failure.
    refetchMap().catch(() => undefined);
    onAnchorChanged();
  }, [refetchMap, onAnchorChanged]);

  const { job, refetch: refetchJob } = useResearchJob(anchor.last_job_id, reload);
  const jobChanged = useCallback(() => {
    refetchJob().catch(() => undefined);
    reload();
  }, [refetchJob, reload]);

  const handlers = { onSelect: setSelectedId, onContact: setContactId, onScores: setScoresId };
  const { menu, refreshAll } = useNetworkActions({ anchorId: anchor.id, onChanged: jobChanged, onAnchor, ...handlers });
  const fetchRows = useApolloTableFetch<Result>(client, STRATEGIC_RESULTS_TABLE, 'strategicResultsTable', { extraVariables: { anchor_id: anchor.id, job_id: jobId } }, [anchor.id, jobId]);

  // The grid repaints when its columns change, so the menu is read through a ref instead.
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const columns = useMemo(() => resultColumns(t, { onSelect: setSelectedId, onContact: setContactId, onScores: setScoresId, menu: (row) => menuRef.current(row) }), [t]);
  const externalFilters = useMemo(() => [{ field: 'entity_type', op: 'in' as const, values: types }], [types]);
  const getRowStyle = useCallback((row: Result) => (row.entity.id === selectedId ? { backgroundColor: selectedColor } : undefined), [selectedId, selectedColor]);
  const selection = useMemo(() => (bulkActions ? { onChange: (rows: Result[]) => setTicked(rows.map(rowId)), clearRef: clearTicks } : undefined), [bulkActions]);

  return (
    <Stack spacing={2} data-testid="strategic-workspace">
      <AnchorCard anchor={anchor} linkHome={!onAnchor} onChanged={reload} />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {toolbar}
        <DuncitButton size="small" variant="outlined" startIcon={<RefreshIcon />} disabled={anchor.research_status === 'NEVER' || job?.status === 'RUNNING'} onClick={() => refreshAll(anchor.name)} data-testid="strategic-refresh-all">
          {t('strategic.actions.refreshResearch')}
        </DuncitButton>
        <ExportMenu variables={scope} />
        <HistorySelect key={`${anchor.last_job_id}|${job?.status}`} anchorId={anchor.id} value={jobId} onChange={setJobId} />
      </Stack>
      {job ? <ResearchProgress job={job} onChanged={jobChanged} /> : null}
      <TypeFilter value={types} onChange={setTypes} />
      <NetworkMap anchor={anchor} network={mapData?.strategicMapNetwork} radiusKm={job?.config.radius_km ?? null} selectedId={selectedId} onSelect={setSelectedId} />
      {selectedId ? <SelectedCard key={selectedId} anchorId={anchor.id} targetId={selectedId} onContact={setContactId} onScores={setScoresId} onAnchor={onAnchor} onClear={() => setSelectedId(null)} /> : null}
      <Typography variant="h6" component="h3">
        {t('strategic.results.title', { vars: { name: anchor.name } })}
      </Typography>
      <DuncitTable<Result>
        tableId={tableId}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowId}
        onRowClick={(row) => setSelectedId(row.entity.id)}
        getRowStyle={getRowStyle}
        toolbarActions={bulkActions && ticked.length > 0 ? bulkActions(ticked, () => clearTicks.current?.()) : undefined}
        emptyText={t('strategic.results.empty')}
        searchPlaceholder={t('strategic.results.search')}
        defaultSort={{ field: 'compatibility_score', dir: 'desc' }}
        refetchRef={reloadTable}
        externalFilters={externalFilters}
        selection={selection}
        onQueryChange={setSnapshot}
        ariaLabel={t('strategic.results.title', { vars: { name: anchor.name } })}
      />
      <ContactDrawer entityId={contactId} onClose={() => setContactId(null)} actions={contactActions} />
      {scoresId ? <ScoreDrawer key={scoresId} anchorId={anchor.id} targetId={scoresId} onClose={() => setScoresId(null)} onChanged={reload} /> : null}
    </Stack>
  );
}
