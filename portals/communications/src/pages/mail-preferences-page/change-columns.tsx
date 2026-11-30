import { Box, Chip, Typography } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { Translator } from '@duncit/app-settings';
import { actionLabel, reasonLabel, reasonOptions, sourceLabel, triggerLabel, triggerOptions } from './labels';
import type { PreferenceChangeRow } from './queries';

type T = Translator['t'];

const DATE_TIME_FORMAT = 'd MMM yyyy, HH:mm';

/**
 * Who made the change — the account's name over the address or number it belongs to.
 *
 * Both, not one: a newsletter contact has no account and would be a blank cell,
 * and two people at the same company are told apart by the address, not the
 * name.
 */
export const renderPerson = (name: string, contact: string) => (
  <Box sx={{ lineHeight: 1.2 }}>
    {name && (
      <Typography variant="body2" component="div" sx={{ fontWeight: 700 }}>
        {name}
      </Typography>
    )}
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
      {contact}
    </Typography>
  </Box>
);

/** Opted out reads as the loud one: it is the signal the page exists for. */
export function ActionChip({ enabled, label }: Readonly<{ enabled: boolean; label: string }>) {
  return <Chip size="small" variant={enabled ? 'outlined' : 'filled'} color={enabled ? 'success' : 'error'} label={label} />;
}

/** The columns both channels end with: what happened, where, how, why and when. */
export function changeColumns<R extends PreferenceChangeRow>(t: T, triggers: readonly string[]): DuncitColumn<R>[] {
  return [
    {
      field: 'enabled',
      headerName: t('mailPreference.analytics.columnAction'),
      width: 150,
      type: 'boolean',
      cellRenderer: (row) => <ActionChip enabled={row.enabled} label={actionLabel(t, row.enabled)} />,
      valueGetter: (row) => actionLabel(t, row.enabled),
    },
    {
      field: 'source',
      headerName: t('mailPreference.analytics.columnSource'),
      type: 'text',
      minWidth: 160,
      valueGetter: (row) => sourceLabel(t, row.source, row.source_detail),
    },
    {
      field: 'trigger',
      headerName: t('mailPreference.analytics.columnHow'),
      type: 'enum',
      options: triggerOptions(t, triggers),
      minWidth: 210,
      valueGetter: (row) => triggerLabel(t, row.trigger),
    },
    {
      field: 'reason',
      headerName: t('mailPreference.analytics.columnReason'),
      type: 'enum',
      options: reasonOptions(t),
      minWidth: 170,
      valueGetter: (row) => reasonLabel(t, row),
    },
    dateColumn<R>({
      headerName: t('mailPreference.analytics.columnWhen'),
      width: 180,
      format: DATE_TIME_FORMAT,
    }),
  ];
}
