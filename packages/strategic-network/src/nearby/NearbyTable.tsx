import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import BookmarkAddIcon from '@mui/icons-material/BookmarkAdd';
import RouteIcon from '@mui/icons-material/Route';
import { useApolloClient } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch, type RowMenuItem, type TableQuerySnapshot } from '@duncit/table';
import { nearbyViewFilters, type NearbyView } from '@duncit/utils';
import { useTranslation } from '../i18n';
import type { NearbyMap, NearbyMatch } from '../types';
import { nearbyColumns } from './nearbyColumns';
import { NEARBY_MATCHES_TABLE } from './nearbyQueries';

/** How many routes the server measures in one go. */
const MEASURE_MAX = 25;

interface Props {
  map: NearbyMap;
  tableId: string;
  /** The kind being shown. */
  view: NearbyView;
  selectedId: string | null;
  reloadRef: RefObject<(() => void) | null>;
  onSelect: (id: string) => void;
  onContact: (id: string) => void;
  onMeasure: (ids: string[]) => Promise<unknown>;
  onShortlist: (ids: string[], clear: () => void) => void;
  onQueryChange: (snapshot: TableQuerySnapshot) => void;
  menu: (row: NearbyMatch) => RowMenuItem[];
}

const rowId = (row: NearbyMatch) => row.record_id;

/** Everybody on the list, with the CRM as it is now. Ticked rows can be shortlisted or measured together. */
export default function NearbyTable({ map, tableId, view, selectedId, reloadRef, onSelect, onContact, onMeasure, onShortlist, onQueryChange, menu }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const selectedColor = useTheme().palette.action.selected;
  const [ticked, setTicked] = useState<string[]>([]);
  const clearTicks = useRef<(() => void) | null>(null);
  const { anchor, can_manage, crm_statuses, categories } = map;
  const fetchRows = useApolloTableFetch<NearbyMatch>(client, NEARBY_MATCHES_TABLE, 'strategicNearbyMatchesTable', { extraVariables: { anchor_id: anchor.id } }, [anchor.id]);

  // The grid repaints when its columns change, so the menu is read through a ref instead.
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const columns = useMemo(
    () => nearbyColumns(t, { crm_statuses, categories }, { onSelect, onContact: can_manage ? onContact : undefined, menu: (row) => menuRef.current(row) }),
    [t, crm_statuses, categories, can_manage, onSelect, onContact]
  );
  const shown = useMemo(() => nearbyViewFilters(view), [view]);
  const getRowStyle = useCallback((row: NearbyMatch) => (row.record_id === selectedId ? { backgroundColor: selectedColor } : undefined), [selectedId, selectedColor]);
  const selection = useMemo(() => (can_manage ? { onChange: (rows: NearbyMatch[]) => setTicked(rows.map(rowId)), clearRef: clearTicks } : undefined), [can_manage]);
  const tooMany = ticked.length > MEASURE_MAX;

  const toolbar =
    ticked.length > 0 ? (
      <>
        {tooMany ? (
          <Typography variant="body2" role="status">
            {t('strategic.nearby.measureMax', { vars: { max: MEASURE_MAX } })}
          </Typography>
        ) : null}
        <DuncitButton size="small" startIcon={<RouteIcon />} disabled={tooMany} onClick={() => onMeasure(ticked)} data-testid="nearby-measure-ticked">
          {t('strategic.nearby.measureFor', { count: ticked.length })}
        </DuncitButton>
        <DuncitButton size="small" variant="contained" startIcon={<BookmarkAddIcon />} onClick={() => onShortlist(ticked, () => clearTicks.current?.())} data-testid="nearby-shortlist-ticked">
          {t('strategic.shortlist.save', { count: ticked.length })}
        </DuncitButton>
      </>
    ) : undefined;

  return (
    <DuncitTable<NearbyMatch>
      tableId={tableId}
      ariaLabel={t('strategic.nearby.title')}
      columns={columns}
      fetchRows={fetchRows}
      externalFilters={shown}
      getRowId={rowId}
      onRowClick={(row) => onSelect(row.record_id)}
      getRowStyle={getRowStyle}
      selection={selection}
      toolbarActions={toolbar}
      emptyText={t('strategic.nearby.empty')}
      searchPlaceholder={t('strategic.nearby.search')}
      defaultSort={{ field: 'distance_km', dir: 'asc' }}
      refetchRef={reloadRef}
      onQueryChange={onQueryChange}
    />
  );
}
