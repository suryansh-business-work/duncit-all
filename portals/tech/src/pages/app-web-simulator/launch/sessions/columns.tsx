import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatDateTime } from '@duncit/app-settings';
import { rowMenuColumn, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import EnvironmentChip from '../../shared/EnvironmentChip';
import { ENVIRONMENT_KEY, labelOf, optionsOf } from '../../shared/labels';
import { AUTH_STATUS_KEY, SESSION_MODE_KEY, SESSION_STATUS_COLOR, SESSION_STATUS_KEY } from './labels';
import type { SessionRow } from './queries';

interface Actions {
  canClose: boolean;
  onOpen: (session: SessionRow) => void;
  onClose: (session: SessionRow) => void;
}

const timeOf = (value: string | null | undefined): string => (value ? formatDateTime(value) : '—');

/** Every session there was, newest first. */
export function sessionColumns(t: Translate, { canClose, onOpen, onClose }: Actions): DuncitColumn<SessionRow>[] {
  return [
    { field: 'created_at', headerName: t('simulator.session.colStarted'), width: 190, type: 'date', valueGetter: (row) => timeOf(row.created_at) },
    { field: 'application_name', headerName: t('simulator.session.application'), flex: 1, minWidth: 180, type: 'text', filterable: false },
    {
      field: 'environment',
      headerName: t('simulator.session.environment'),
      width: 140,
      type: 'enum',
      options: optionsOf(ENVIRONMENT_KEY, t),
      cellRenderer: (row) => <EnvironmentChip environment={row.environment} />,
      valueGetter: (row) => labelOf(ENVIRONMENT_KEY, row.environment, t),
    },
    { field: 'device_name', headerName: t('simulator.session.device'), flex: 1, minWidth: 160, type: 'text', filterable: false },
    { field: 'mode', headerName: t('simulator.session.colMode'), width: 130, type: 'enum', options: optionsOf(SESSION_MODE_KEY, t), valueGetter: (row) => labelOf(SESSION_MODE_KEY, row.mode, t) },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 170,
      type: 'enum',
      options: optionsOf(SESSION_STATUS_KEY, t),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={SESSION_STATUS_COLOR} label={labelOf(SESSION_STATUS_KEY, row.status, t)} />,
      valueGetter: (row) => labelOf(SESSION_STATUS_KEY, row.status, t),
    },
    { field: 'auth_status', headerName: t('simulator.session.signIn'), width: 160, type: 'enum', options: optionsOf(AUTH_STATUS_KEY, t), valueGetter: (row) => labelOf(AUTH_STATUS_KEY, row.auth_status, t) },
    {
      field: 'account_label',
      headerName: t('simulator.session.account'),
      flex: 1,
      minWidth: 160,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.account_label || t('simulator.session.guest'),
    },
    { field: 'owner_name', headerName: t('simulator.session.owner'), width: 160, type: 'text', sortable: false, filterable: false },
    { field: 'ended_at', headerName: t('simulator.session.colEnded'), width: 190, type: 'date', filterable: false, valueGetter: (row) => timeOf(row.ended_at) },
    rowMenuColumn<SessionRow>({
      headerName: t('shell.common.actions'),
      width: 90,
      ariaLabel: (row) => t('simulator.session.rowMenu', { vars: { application: row.application_name } }),
      items: (row) => [
        { key: 'open', label: t('simulator.session.open'), icon: <OpenInNewIcon fontSize="small" />, onClick: () => onOpen(row) },
        ...(row.live && canClose
          ? [{ key: 'close', label: t('simulator.session.close'), icon: <CloseIcon fontSize="small" />, destructive: true, onClick: () => onClose(row) }]
          : []),
      ],
    }),
  ];
}
