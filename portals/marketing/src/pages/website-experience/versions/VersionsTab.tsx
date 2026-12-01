import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import type { WebsiteExperienceVersion } from '@duncit/gql-types';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, clientTableFetch, dateColumn, rowMenuColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { LOG_ACTION_LABEL, wordOf } from '../copy/words';
import type { Lifecycle } from '../lifecycle/useLifecycle';
import type { VersionsData } from '../queries';
import type { ExperienceRecord, ExperienceSystem } from '../system';

type Version = WebsiteExperienceVersion;

interface Props {
  system: ExperienceSystem;
  record: ExperienceRecord;
  canRollback: boolean;
  change: Lifecycle['change'];
}

const NO_VERSIONS: readonly Version[] = [];
const ROLLED_BACK = 'ROLLED_BACK_TO_';
const NOTE_LABEL = { ...LOG_ACTION_LABEL, SAVED: 'marketing.websiteExperience.version.saved' } as const;

const getRowId = ({ version }: Version) => String(version);

/** Why a version was kept, in words. */
export function versionNote(t: Translate, note: string): string {
  if (note.startsWith(ROLLED_BACK)) return t('marketing.websiteExperience.version.rolledBackTo', { vars: { version: note.slice(ROLLED_BACK.length) } });
  return wordOf(t, NOTE_LABEL, note);
}

interface Context {
  t: Translate;
  formatDateTime: (date: Date) => string;
  record: ExperienceRecord;
  canRollback: boolean;
  rollback: (version: number) => void;
}

/** What a version is to visitors and to the editor. */
function stateOf({ version, published }: Version, record: ExperienceRecord, t: Translate): string {
  if (version === record.live_version) return t('marketing.websiteExperience.version.live');
  if (version === record.version) return t('marketing.websiteExperience.version.working');
  return published ? t('marketing.websiteExperience.version.wasLive') : t('marketing.websiteExperience.version.saved');
}

function columnsOf({ t, formatDateTime, record, canRollback, rollback }: Context): DuncitColumn<Version>[] {
  const rollbackItem = (row: Version) => ({ key: 'rollback', label: t('marketing.websiteExperience.version.rollback'), icon: <RestoreIcon fontSize="small" />, onClick: () => rollback(row.version) });
  return [
    { field: 'version', headerName: t('marketing.websiteExperience.version.number'), type: 'number', width: 110, valueGetter: (row) => row.version },
    {
      field: 'published',
      headerName: t('shell.common.status'),
      type: 'text',
      width: 160,
      valueGetter: (row) => stateOf(row, record, t),
      cellRenderer: (row) => <StatusChip status={row.version === record.live_version ? 'LIVE' : 'SAVED'} colorMap={{ LIVE: 'success' }} label={stateOf(row, record, t)} />,
    },
    { field: 'name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name },
    { field: 'note', headerName: t('marketing.websiteExperience.version.why'), type: 'text', width: 200, valueGetter: (row) => versionNote(t, row.note) },
    { field: 'saved_by', headerName: t('marketing.websiteExperience.version.savedBy'), type: 'text', width: 180, valueGetter: (row) => row.saved_by },
    dateColumn<Version>({ field: 'saved_at', headerName: t('marketing.websiteExperience.version.savedAt'), hide: false, width: 190, formatDate: formatDateTime }),
    rowMenuColumn<Version>({
      ariaLabel: (row) => t('marketing.websiteExperience.version.optionsFor', { vars: { version: String(row.version) } }),
      items: (row) => (canRollback && row.version !== record.version ? [rollbackItem(row)] : []),
    }),
  ];
}

/** Every version that was saved, and the way back to one. */
export default function VersionsTab({ system, record, canRollback, change }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery<VersionsData>(system.documents.versions, { variables: { id: record.id }, fetchPolicy: 'cache-and-network' });
  const versions = data?.versions ?? NO_VERSIONS;

  const rollback = useCallback(
    (to: number) => {
      const ask = async () => {
        const yes = await confirm({
          title: t('marketing.websiteExperience.version.rollbackTitle', { vars: { version: String(to) } }),
          message: t(record.status === 'ACTIVE' || record.status === 'SCHEDULED' ? 'marketing.websiteExperience.version.rollbackLive' : 'marketing.websiteExperience.version.rollbackText'),
          confirmLabel: t('marketing.websiteExperience.version.rollback'),
          confirmColor: 'warning',
        });
        if (yes && (await change('ROLLBACK', record, system.documents.rollback, { to_version: to }))) await refetch();
      };
      fireAndForget(ask(), logs.portal.marketing, system.id, 'rollback');
    },
    [change, confirm, record, refetch, system, t],
  );

  const columns = useMemo(() => columnsOf({ t, formatDateTime, record, canRollback, rollback }), [canRollback, formatDateTime, record, rollback, t]);
  const fetchRows = useMemo(() => clientTableFetch<Version>(versions, (row) => `${row.version} ${row.name} ${row.saved_by}`, columns), [columns, versions]);

  if (error && !data) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (loading && !data) return <LinearProgress aria-label={t('marketing.websiteExperience.loading')} />;
  return (
    <DuncitTable<Version>
      ariaLabel={t('marketing.websiteExperience.version.title')}
      tableId={`${system.id}-versions`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.websiteExperience.version.empty')}
      defaultSort={{ field: 'version', dir: 'desc' }}
    />
  );
}
