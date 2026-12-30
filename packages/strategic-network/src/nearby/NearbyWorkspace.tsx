import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stack } from '@mui/material';
import { tableQueryToGql, type TableQuerySnapshot } from '@duncit/table';
import { defaultNearbyView, type NearbyView } from '@duncit/utils';
import AreaUsersDrawer from '../readiness/AreaUsersDrawer';
import ReadinessCard from '../readiness/ReadinessCard';
import type { NearbyMap } from '../types';
import FindNearby from './FindNearby';
import { type NearbyContactActions } from './NearbyContactDrawer';
import NearbyFocus from './NearbyFocus';
import NearbyOverlays, { type Panel, type Picked } from './NearbyOverlays';
import NearbySummary from './NearbySummary';
import NearbyTable from './NearbyTable';
import NearbyToolbar from './NearbyToolbar';
import { useNearbyActions } from './useNearbyActions';
import ViewChips from './ViewChips';

export interface NearbyOptions {
  /** Keeps this table's columns apart from another screen's. */
  tableId: string;
  /** A portal's own call, WhatsApp and email buttons, shown on an open contact. */
  contactActions?: NearbyContactActions;
  /** Extra buttons, first in the row. */
  toolbar?: ReactNode;
  /** Link to the list in Strategic Onboarding, for a screen that is not it. */
  linkHome?: boolean;
}

interface Props extends NearbyOptions {
  map: NearbyMap;
  onMap: (map: NearbyMap) => void;
}

/** What the table is searching and filtering by, the kind being shown included, in the shape the map's pins are asked for. */
function queryOf(snapshot: TableQuerySnapshot | null) {
  if (!snapshot) return null;
  const { search, filters } = tableQueryToGql(snapshot.query).query;
  return { search, filters };
}

/** One record and everybody Duncit already has around it. The map and the table always show the same matches. */
export default function NearbyWorkspace({ map, onMap, tableId, contactActions, toolbar, linkHome = false }: Readonly<Props>) {
  const anchorId = map.anchor.id;
  const made = map.status === 'READY';
  const [finding, setFinding] = useState(!made);
  const [mapShown, setMapShown] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot | null>(null);
  // Counted up when the rows changed, so an open match is read again.
  const [version, setVersion] = useState(0);
  const [view, setView] = useState<NearbyView>(() => defaultNearbyView(map.anchor.entity_type));
  const [usersOpen, setUsersOpen] = useState(false);
  const reloadTable = useRef<(() => void) | null>(null);

  const query = useMemo(() => queryOf(snapshot), [snapshot]);
  const show = useCallback((next: NearbyView) => {
    setView(next);
    setSelectedId(null);
  }, []);

  const changed = useCallback(() => {
    reloadTable.current?.();
    setVersion((count) => count + 1);
  }, []);
  const take = useCallback(
    (next: NearbyMap) => {
      onMap(next);
      setSelectedId(null);
      setFinding(next.status !== 'READY');
      changed();
    },
    [onMap, changed]
  );
  const actions = useNearbyActions({ map, onMap: take, onChanged: changed, onSelect: setSelectedId, onContact: setContactId });
  const manage = map.can_manage;
  const cancelFind = made ? () => setFinding(false) : undefined;

  return (
    <Stack spacing={2} data-testid="nearby-workspace">
      <NearbySummary map={map} linkHome={linkHome}>
        <NearbyToolbar
          map={map}
          query={query}
          finding={finding}
          mapShown={mapShown}
          refreshing={actions.busy}
          onFind={() => setFinding((open) => !open)}
          onRefresh={actions.refresh}
          onImport={() => setPanel('pdf')}
          onShortlists={() => setPanel('shortlists')}
          onToggleMap={() => setMapShown((shown) => !shown)}
        >
          {toolbar}
        </NearbyToolbar>
      </NearbySummary>
      {finding && manage ? <FindNearby key={anchorId} map={map} onFound={take} onCancel={cancelFind} /> : null}
      <ReadinessCard map={map} onUsers={() => setUsersOpen(true)} />
      {made ? <ViewChips map={map} value={view} onChange={show} /> : null}
      <NearbyFocus map={map} query={query} mapShown={mapShown} selectedId={selectedId} version={version} measure={actions.measure} onSelect={setSelectedId} onContact={setContactId} />
      {made ? (
        <NearbyTable
          map={map}
          tableId={tableId}
          view={view}
          selectedId={selectedId}
          reloadRef={reloadTable}
          onSelect={setSelectedId}
          onContact={setContactId}
          onMeasure={actions.measure}
          onShortlist={(ids, clear) => setPicked({ ids, clear })}
          onQueryChange={setSnapshot}
          menu={actions.menu}
        />
      ) : null}
      {usersOpen ? <AreaUsersDrawer anchorId={anchorId} onClose={() => setUsersOpen(false)} /> : null}
      <NearbyOverlays
        anchorId={anchorId}
        canManage={manage}
        contactId={contactId}
        contactActions={contactActions}
        panel={panel}
        picked={picked}
        shortlist={actions.shortlist}
        onContact={setContactId}
        onPanel={setPanel}
        onPicked={setPicked}
      />
    </Stack>
  );
}
