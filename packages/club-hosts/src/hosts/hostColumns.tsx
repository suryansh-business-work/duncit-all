import { Chip } from '@mui/material';
import { ContactChips } from '@duncit/pod-details';
import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '../i18n/useTranslation';
import type { ClubHostRow } from '../types';
import HostIdentity from './HostIdentity';
import HostScoreBar from './HostScoreBar';
import { hostLastPodLabel, hostMonthProgress } from './hostDisplay';

/**
 * Hosts table columns. Every value is computed per row by the server (contacts,
 * month, score), so only the plain ones sort; none filter on the client.
 */
export const clubHostColumns = (t: Translate): DuncitColumn<ClubHostRow>[] => [
  {
    field: 'name',
    headerName: t('clubAdmin.hosts.colHost'),
    flex: 1,
    minWidth: 200,
    type: 'text',
    cellRenderer: (host) => <HostIdentity host={host} />,
    valueGetter: (host) => host.name,
  },
  {
    field: 'contact',
    headerName: t('clubAdmin.hosts.colContact'),
    minWidth: 260,
    type: 'text',
    sortable: false,
    filterable: false,
    cellRenderer: (host) => <ContactChips contact={host} testId={`club-host-contact-${host.user_id}`} />,
    valueGetter: (host) => [host.phone, host.whatsapp, host.email].filter(Boolean).join(' '),
  },
  {
    field: 'last_pod_at',
    headerName: t('clubAdmin.hosts.colLastPod'),
    width: 150,
    type: 'text',
    filterable: false,
    valueGetter: (host) => hostLastPodLabel(host.last_pod_at, t),
  },
  {
    field: 'completed_this_month',
    headerName: t('clubAdmin.hosts.colThisMonth'),
    width: 130,
    // Shown as "done / target"; sorted server-side on the completed count.
    type: 'text',
    filterable: false,
    valueGetter: (host) => hostMonthProgress(host, t),
  },
  {
    field: 'score',
    headerName: t('clubAdmin.hosts.colScore'),
    width: 170,
    type: 'number',
    filterable: false,
    cellRenderer: (host) => <HostScoreBar score={host.score} />,
    valueGetter: (host) => host.score,
  },
  {
    field: 'upcoming_count',
    headerName: t('clubAdmin.hosts.colUpcoming'),
    width: 110,
    type: 'number',
    filterable: false,
    valueGetter: (host) => host.upcoming_count,
  },
  {
    field: 'engagement_status_label',
    headerName: t('clubAdmin.hosts.colStatus'),
    width: 170,
    type: 'text',
    filterable: false,
    cellRenderer: (host) => <Chip size="small" variant="outlined" label={host.engagement_status_label} />,
    valueGetter: (host) => host.engagement_status_label,
  },
];
