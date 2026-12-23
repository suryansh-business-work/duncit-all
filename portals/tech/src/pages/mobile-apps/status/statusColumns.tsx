import { Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import type { useTranslation } from '@duncit/shell';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { CHECK_KEY, RELEASE_STATE_COLOR, RELEASE_STATE_KEY } from '../labels';
import type { StoreStatusRow } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The blockers named in the cell before the rest fold into a count. */
export const VISIBLE_BLOCKERS = 2;

const AVAILABILITY_KEY: Record<string, string> = { INDIA: 'techMobile.availabilityIndia', GLOBAL: 'techMobile.availabilityGlobal' };

/** The version the row is about, with the build beside it. */
export const versionLabel = (row: StoreStatusRow, none: string): string => {
  if (!row.version) return none;
  return row.build_number ? `${row.version} (${row.build_number})` : row.version;
};

function BlockersCell({ row, t }: Readonly<{ row: StoreStatusRow; t: Translate }>) {
  if (row.error && row.blockers.length === 0) return <Typography variant="body2" sx={{ color: 'error.main' }}>{row.error}</Typography>;
  if (row.blockers.length === 0) return <Chip size="small" color="success" label={t('techMobile.statusReady')} />;
  const shown = row.blockers.slice(0, VISIBLE_BLOCKERS);
  const more = row.blockers.length - shown.length;
  return (
    <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: 'wrap', py: 0.5 }}>
      {shown.map((item) => (
        <Tooltip key={item.key} title={[item.detail, item.fix].filter(Boolean).join(' ')}>
          <Chip size="small" color="error" variant="outlined" label={t(CHECK_KEY[item.key] ?? 'techMobile.statusBlockerOther')} />
        </Tooltip>
      ))}
      {more > 0 && <Chip size="small" label={t('techMobile.statusMoreBlockers', { vars: { count: String(more) } })} />}
    </Stack>
  );
}

/** One row per application and platform: where it stands in the store, and what stops the next release. */
export function makeStatusColumns(t: Translate, onCheck: (row: StoreStatusRow) => void): DuncitColumn<StoreStatusRow>[] {
  const stateOptions = Object.keys(RELEASE_STATE_KEY).map((value) => ({ value, label: t(RELEASE_STATE_KEY[value]) }));
  const platformOptions = [
    { value: 'ANDROID', label: t('techMobile.android') },
    { value: 'IOS', label: t('techMobile.ios') },
  ];
  return [
    { field: 'app_name', headerName: t('techMobile.colApplication'), flex: 1, minWidth: 150, type: 'text', valueGetter: (row) => row.app_name },
    {
      field: 'platform',
      headerName: t('techMobile.colPlatform'),
      width: 120,
      type: 'enum',
      options: platformOptions,
      valueGetter: (row) => row.platform,
      cellRenderer: (row) => t(row.platform === 'ANDROID' ? 'techMobile.android' : 'techMobile.ios'),
    },
    {
      field: 'version',
      headerName: t('techMobile.colVersion'),
      width: 150,
      type: 'text',
      valueGetter: (row) => versionLabel(row, t('techMobile.none')),
    },
    {
      field: 'state',
      headerName: t('techMobile.colStoreState'),
      width: 200,
      type: 'enum',
      options: stateOptions,
      valueGetter: (row) => row.state ?? '',
      cellRenderer: (row) =>
        row.state ? (
          <Tooltip title={row.store_state}>
            <Chip size="small" color={RELEASE_STATE_COLOR[row.state] ?? 'default'} label={t(RELEASE_STATE_KEY[row.state])} />
          </Tooltip>
        ) : (
          t(row.configured ? 'techMobile.statusNoRelease' : 'techMobile.storeNotConfigured')
        ),
    },
    {
      field: 'live_version',
      headerName: t('techMobile.colLiveVersion'),
      width: 130,
      type: 'text',
      valueGetter: (row) => row.live_version || t('techMobile.none'),
    },
    dateColumn<StoreStatusRow>({ field: 'last_submit_at', headerName: t('techMobile.colLastSubmit'), width: 175, hide: false }),
    {
      field: 'availability',
      headerName: t('techMobile.colSoldIn'),
      width: 120,
      type: 'text',
      valueGetter: (row) => t(AVAILABILITY_KEY[row.availability] ?? 'techMobile.none'),
    },
    {
      field: 'blockers',
      headerName: t('techMobile.colBlockers'),
      flex: 1.5,
      minWidth: 260,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.blockers.map((item) => item.key).join(' '),
      cellRenderer: (row) => <BlockersCell row={row} t={t} />,
    },
    {
      field: 'actions',
      headerName: '',
      width: 70,
      type: 'actions',
      valueGetter: () => '',
      cellRenderer: (row) => {
        const label = t('techMobile.statusOpenCheck', { vars: { app: row.app_name, platform: t(row.platform === 'ANDROID' ? 'techMobile.android' : 'techMobile.ios') } });
        return (
          <Tooltip title={label}>
            <IconButton size="small" aria-label={label} onClick={() => onCheck(row)}>
              <FactCheckIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        );
      },
    },
  ];
}
