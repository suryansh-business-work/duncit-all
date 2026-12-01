import { useMemo, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { WebsiteExperienceLog } from '@duncit/gql-types';
import { DuncitTable, EM_DASH, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { LOG_ACTION_LABEL, optionsOf, siteNames, SITE_LABEL, SOURCE_LABEL, STATUS_LABEL, wordOf } from '../copy/words';
import type { ExperienceSystem } from '../system';
import { SITES } from '../types';
import LogDrawer from './LogDrawer';

type Log = WebsiteExperienceLog;

interface Props {
  system: ExperienceSystem;
  /** One record's log; all of them without it. */
  entityId?: string;
}

const getRowId = (row: Log) => row.id;
const SOURCES = ['PORTAL', 'MCP'] as const;
const ACTIONS = Object.keys(LOG_ACTION_LABEL) as (keyof typeof LOG_ACTION_LABEL)[];

function columnsOf(t: Translate, formatDateTime: (date: Date) => string, withName: boolean): DuncitColumn<Log>[] {
  const name: DuncitColumn<Log> = { field: 'entity_name', headerName: t('shell.common.name'), type: 'text', flex: 1, minWidth: 180, filterable: false, valueGetter: (row) => row.entity_name };
  return [
    dateColumn<Log>({ field: 'created_at', headerName: t('marketing.websiteExperience.log.when'), hide: false, width: 190, formatDate: formatDateTime }),
    ...(withName ? [name] : []),
    { field: 'action', headerName: t('marketing.websiteExperience.log.action'), type: 'enum', options: optionsOf(ACTIONS, LOG_ACTION_LABEL, t), width: 180, valueGetter: (row) => wordOf(t, LOG_ACTION_LABEL, row.action) },
    { field: 'actor_name', headerName: t('marketing.websiteExperience.log.who'), type: 'text', width: 180, filterable: false, valueGetter: (row) => row.actor_name },
    { field: 'source', headerName: t('marketing.websiteExperience.log.source'), type: 'enum', options: optionsOf(SOURCES, SOURCE_LABEL, t), width: 140, sortable: false, valueGetter: (row) => t(SOURCE_LABEL[row.source]) },
    { field: 'sites', headerName: t('marketing.websiteExperience.websites'), type: 'enum', options: optionsOf(SITES, SITE_LABEL, t), width: 220, sortable: false, valueGetter: (row) => siteNames(t, row.sites) || EM_DASH },
    { field: 'status', headerName: t('shell.common.status'), type: 'text', width: 130, sortable: false, filterable: false, valueGetter: (row) => (row.status ? t(STATUS_LABEL[row.status]) : EM_DASH) },
    { field: 'version', headerName: t('marketing.websiteExperience.version.number'), type: 'number', width: 110, sortable: false, filterable: false, valueGetter: (row) => row.version ?? EM_DASH },
  ];
}

/** Who did what, newest first. A row opens what it changed. */
export default function LogsTable({ system, entityId }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [opened, setOpened] = useState<Log | null>(null);
  const only = entityId ? [{ field: 'entity_id', op: 'eq' as const, value: entityId }] : [];
  const fetchRows = useApolloTableFetch<Log>(client, system.documents.logs, system.logsKey, { extraFilters: only }, [entityId]);
  const columns = useMemo(() => columnsOf(t, formatDateTime, !entityId), [entityId, formatDateTime, t]);

  return (
    <>
      <DuncitTable<Log>
        ariaLabel={t('marketing.websiteExperience.tab.logs')}
        tableId={`${system.id}-logs`}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpened}
        emptyText={t('marketing.websiteExperience.log.empty')}
        searchPlaceholder={t('marketing.websiteExperience.log.search')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />
      {opened && <LogDrawer log={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
