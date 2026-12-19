import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Stack } from '@mui/material';
import { tableQueryToGql, type TableQuerySnapshot } from '@duncit/table';
import { ShortlistForm } from '../forms/shortlist';
import type { NearbyMap } from '../types';
import FindNearby from './FindNearby';
import NearbyContactDrawer, { type NearbyContactActions } from './NearbyContactDrawer';
import NearbyMapPanel from './NearbyMapPanel';
import NearbyMatchCard from './NearbyMatchCard';
import NearbyPdfDialog from './NearbyPdfDialog';
import NearbyShortlistsDrawer from './NearbyShortlistsDrawer';
import NearbySummary from './NearbySummary';
import NearbyTable from './NearbyTable';
import NearbyToolbar from './NearbyToolbar';
import { useNearbyActions } from './useNearbyActions';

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

interface Picked {
  ids: string[];
  clear: () => void;
}

const nothing = () => undefined;

/** One record and everybody Duncit already has around it. The map and the table always show the same matches. */
export default function NearbyWorkspace({ map, onMap, tableId, contactActions, toolbar, linkHome = false }: Readonly<Props>) {
  const anchorId = map.anchor.id;
  const made = map.status === 'READY';
  const [finding, setFinding] = useState(!made);
  const [mapShown, setMapShown] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'pdf' | 'shortlists' | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot | null>(null);
  // Counted up when the rows changed, so an open match is read again.
  const [version, setVersion] = useState(0);
  const reloadTable = useRef<(() => void) | null>(null);

  const query = useMemo(() => {
    if (!snapshot) return null;
    const { search, filters } = tableQueryToGql(snapshot.query).query;
    return { search, filters };
  }, [snapshot]);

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
      {finding && manage ? <FindNearby key={anchorId} map={map} onFound={take} onCancel={made ? () => setFinding(false) : undefined} /> : null}
      {made && mapShown && query ? <NearbyMapPanel key={map.refreshed_at} map={map} query={query} selectedId={selectedId} onSelect={setSelectedId} /> : null}
      {selectedId ? (
        <NearbyMatchCard
          key={`${selectedId}|${version}`}
          anchorId={anchorId}
          recordId={selectedId}
          onContact={manage ? setContactId : undefined}
          onMeasure={manage ? actions.measure : undefined}
          onClear={() => setSelectedId(null)}
        />
      ) : null}
      {made ? (
        <NearbyTable
          map={map}
          tableId={tableId}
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
      {contactId ? <NearbyContactDrawer key={contactId} anchorId={anchorId} recordId={contactId} onClose={() => setContactId(null)} actions={contactActions} /> : null}
      {panel === 'shortlists' ? <NearbyShortlistsDrawer anchorId={anchorId} canManage={manage} onClose={() => setPanel(null)} /> : null}
      {panel === 'pdf' ? <NearbyPdfDialog anchorId={anchorId} onClose={() => setPanel(null)} onShortlist={(ids) => setPicked({ ids, clear: nothing })} /> : null}
      {picked ? (
        <ShortlistForm
          onClose={() => setPicked(null)}
          onSubmit={async (values) => {
            if (!(await actions.shortlist(picked.ids, values))) return;
            setPicked(null);
            picked.clear();
          }}
        />
      ) : null}
    </Stack>
  );
}
