import { Chip, Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';

import { ALL_VERIFICATION_TYPES, TONE_CHIP_COLOR, VERIFICATION_LABEL_KEYS } from '../labels';
import {
  logActionKey,
  logOutcomeKey,
  logOutcomeTone,
  logVendorKey,
  VERIFICATION_LOG_ACTIONS,
  VERIFICATION_LOG_OUTCOMES,
  VERIFICATION_LOG_VENDORS,
  type VerificationLogRow,
} from '../logs';
import type { Translate } from '../mui/i18n';

interface Deps {
  t: Translate;
  formatDateTime: (iso: string) => string;
  /** Drop the Person column: the table is already one person's. */
  forOnePerson: boolean;
}

const options = (values: readonly string[], keyOf: (value: string) => string, t: Translate) =>
  values.map((value) => ({ value, label: t(keyOf(value)) }));

/** The trail's columns — every filter and sort is one verificationLogsTable allows. */
export function verificationLogColumns({ t, formatDateTime, forOnePerson }: Deps): DuncitColumn<VerificationLogRow>[] {
  const typeKey = (type: string) => VERIFICATION_LABEL_KEYS[type as keyof typeof VERIFICATION_LABEL_KEYS];
  const columns: DuncitColumn<VerificationLogRow>[] = [
    {
      field: 'created_at',
      headerName: t('verification.logs.when'),
      type: 'date',
      minWidth: 170,
      valueGetter: (row) => formatDateTime(row.created_at),
    },
    {
      field: 'user_name',
      headerName: t('verification.logs.person'),
      type: 'text',
      minWidth: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.user_name || t('verification.logs.system'),
    },
    {
      field: 'action',
      headerName: t('verification.logs.check'),
      type: 'enum',
      options: options(VERIFICATION_LOG_ACTIONS, logActionKey, t),
      minWidth: 160,
      valueGetter: (row) => t(logActionKey(row.action)),
    },
    {
      field: 'type',
      headerName: t('verification.logs.document'),
      type: 'enum',
      options: options(ALL_VERIFICATION_TYPES, typeKey, t),
      minWidth: 120,
      valueGetter: (row) => (row.type ? t(typeKey(row.type)) : ''),
    },
    {
      field: 'vendor',
      headerName: t('verification.logs.vendor'),
      type: 'enum',
      options: options(VERIFICATION_LOG_VENDORS, logVendorKey, t),
      minWidth: 120,
      valueGetter: (row) => t(logVendorKey(row.vendor)),
    },
    {
      field: 'outcome',
      headerName: t('verification.logs.outcome'),
      type: 'enum',
      options: options(VERIFICATION_LOG_OUTCOMES, logOutcomeKey, t),
      minWidth: 140,
      valueGetter: (row) => t(logOutcomeKey(row.outcome)),
      cellRenderer: (row) => (
        <Chip size="small" label={t(logOutcomeKey(row.outcome))} color={TONE_CHIP_COLOR[logOutcomeTone(row.outcome)]} sx={{ fontWeight: 600 }} />
      ),
    },
    {
      field: 'test_mode',
      headerName: t('verification.logs.mode'),
      type: 'boolean',
      minWidth: 90,
      sortable: false,
      valueGetter: (row) => t(row.test_mode ? 'verification.logs.testMode' : 'verification.logs.liveMode'),
    },
    {
      field: 'message',
      headerName: t('verification.logs.message'),
      type: 'text',
      flex: 1,
      minWidth: 240,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.message,
      cellRenderer: (row) => (
        <Typography variant="body2" sx={{ whiteSpace: 'normal' }}>
          {row.detail_last4 ? t('verification.logs.withLast4', { vars: { message: row.message, last4: row.detail_last4 } }) : row.message}
        </Typography>
      ),
    },
    {
      field: 'actor_name',
      headerName: t('verification.logs.by'),
      type: 'text',
      minWidth: 140,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.actor_name || t('verification.logs.system'),
    },
  ];
  return forOnePerson ? columns.filter((column) => column.field !== 'user_name') : columns;
}
