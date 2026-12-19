import type { ReactNode } from 'react';
import BookmarksIcon from '@mui/icons-material/Bookmarks';
import EditLocationAltIcon from '@mui/icons-material/EditLocationAlt';
import MapIcon from '@mui/icons-material/Map';
import RefreshIcon from '@mui/icons-material/Refresh';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n';
import ExportMenu from '../results/ExportMenu';
import type { NearbyMap } from '../types';

interface Props {
  map: NearbyMap;
  /** The table's search and filters, for the export. */
  query: object | null;
  finding: boolean;
  mapShown: boolean;
  refreshing: boolean;
  onFind: () => void;
  onRefresh: () => void;
  onImport: () => void;
  onShortlists: () => void;
  onToggleMap: () => void;
  /** A screen's own buttons, first. */
  children?: ReactNode;
}

/** What this person may do with the list as it stands. Reading, the map and the shortlists are for everybody who may open it. */
export default function NearbyToolbar({ map, query, finding, mapShown, refreshing, onFind, onRefresh, onImport, onShortlists, onToggleMap, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const made = map.status === 'READY';
  return (
    <>
      {children}
      {map.can_manage && map.status !== 'NEVER' ? (
        <DuncitButton size="small" variant="contained" startIcon={<EditLocationAltIcon />} aria-expanded={finding} onClick={onFind} data-testid="nearby-change">
          {t('strategic.nearby.centre.change')}
        </DuncitButton>
      ) : null}
      {made ? (
        <DuncitButton size="small" startIcon={<MapIcon />} aria-pressed={mapShown} onClick={onToggleMap} data-testid="nearby-toggle-map">
          {t(mapShown ? 'strategic.nearby.hideMap' : 'strategic.nearby.showMap')}
        </DuncitButton>
      ) : null}
      {map.can_manage && made ? (
        <DuncitButton size="small" startIcon={<RefreshIcon />} loading={refreshing} onClick={onRefresh} data-testid="nearby-refresh">
          {t('strategic.nearby.refresh')}
        </DuncitButton>
      ) : null}
      {map.can_manage ? (
        <DuncitButton size="small" startIcon={<UploadFileIcon />} onClick={onImport} data-testid="nearby-import">
          {t('strategic.nearby.pdf.import')}
        </DuncitButton>
      ) : null}
      {map.can_manage && made ? <ExportMenu report="nearby" variables={{ anchor_id: map.anchor.id, query }} /> : null}
      <DuncitButton size="small" startIcon={<BookmarksIcon />} onClick={onShortlists} data-testid="nearby-shortlists">
        {t('strategic.nearby.shortlists')}
      </DuncitButton>
    </>
  );
}
