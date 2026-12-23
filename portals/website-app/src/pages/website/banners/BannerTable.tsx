import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { QueryGuard } from '@duncit/ui';
import BannerDialog from './BannerDialog';
import { WEBSITE_BANNERS, type BannerKind, type BannerRow, type BannerSite, type WebsiteBannersData } from './queries';
import { useBannerActions } from './useBannerActions';
import { useBannerColumns } from './useBannerColumns';

interface Props {
  kind: BannerKind;
  days: number;
  allSites: readonly BannerSite[];
}

const B = 'websiteApp.banners';
const getRowId = (row: BannerRow) => row.id;

/** One kind's banners with their counts, a New button, and each row's switches and actions. */
export default function BannerTable({ kind, days, allSites }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<WebsiteBannersData>(WEBSITE_BANNERS, { variables: { kind, days }, fetchPolicy: 'cache-and-network' });
  const [editing, setEditing] = useState<BannerRow | 'new' | null>(null);
  const reload = useCallback(() => fireAndForget(refetch(), logs.portal['website-app'], 'BannerTable', 'refetch'), [refetch]);
  const { toggle, move, destroy } = useBannerActions(reload);
  const siteName = useCallback((site: string) => allSites.find((one) => one.site === site)?.name ?? site, [allSites]);
  const columns = useBannerColumns(kind, { siteName, onEdit: setEditing, onDelete: destroy, onToggle: toggle, onMove: move });
  const rows = data?.websiteBanners;
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], (row) => `${row.track_id} ${row.name} ${row.text} ${row.heading}`, columns), [rows, columns]);
  const strip = kind === 'STRIP';

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setEditing('new')}>
          {t(strip ? `${B}.newStrip` : `${B}.newPage`)}
        </DuncitButton>
      </Stack>
      <QueryGuard loading={loading && !rows} error={rows ? undefined : error} errorText={t(`${B}.loadFailed`)}>
        {() => (
          <DuncitTable<BannerRow>
            tableId={`website-banners-${kind.toLowerCase()}`}
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            emptyText={t(strip ? `${B}.emptyStrips` : `${B}.emptyPages`)}
            searchPlaceholder={t(`${B}.search`)}
          />
        )}
      </QueryGuard>
      <BannerDialog kind={kind} editing={editing} allSites={allSites} onClose={() => setEditing(null)} onSaved={reload} />
    </Stack>
  );
}
