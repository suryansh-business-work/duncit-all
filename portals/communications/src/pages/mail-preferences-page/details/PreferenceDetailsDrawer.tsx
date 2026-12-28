import type { ReactNode } from 'react';
import { Alert, Chip, CircularProgress, Divider, List, ListItem, Stack, Typography } from '@mui/material';
import { DetailsDrawer, InfoRow } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ActionChip } from '../change-columns';
import { actionLabel, reasonLabel, receivesLabel, sourceLabel, triggerLabel } from '../labels';
import type { PreferenceCategory, PreferenceChangeRow } from '../queries';

export interface PreferenceDetailsDrawerProps<R extends PreferenceChangeRow> {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  failed: boolean;
  detail: { log: R; preference: { categories: PreferenceCategory[] }; history: R[] } | null;
  /** The address or number the change belongs to. */
  contactOf: (row: R) => string;
  categoryLabel: (category: string) => string;
  /** The message behind the change, when one is known. */
  messageOf?: (row: R) => string;
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack spacing={1}>
      <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

/** One preference change in full: what, who, when, where, how and why — then what they receive now and everything else they changed. */
export default function PreferenceDetailsDrawer<R extends PreferenceChangeRow>({
  open,
  onClose,
  loading,
  failed,
  detail,
  contactOf,
  categoryLabel,
  messageOf,
}: Readonly<PreferenceDetailsDrawerProps<R>>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const when = (row: R) => (row.created_at ? formatDateTime(row.created_at) : '—');
  const log = detail?.log;
  const message = log && messageOf ? messageOf(log) : '';

  return (
    <DetailsDrawer
      open={open}
      onClose={onClose}
      title={t('mailPreference.analytics.details.title')}
      subtitle={log ? contactOf(log) : undefined}
      closeLabel={t('mailPreference.analytics.details.close')}
    >
      {loading && <CircularProgress aria-label={t('shell.a11y.loading')} />}
      {!loading && failed && <Alert severity="error">{t('mailPreference.analytics.details.loadFailed')}</Alert>}
      {/* Only while it is open: closing drops the row before the drawer has slid away. */}
      {open && !loading && !failed && !detail && <Alert severity="warning">{t('mailPreference.analytics.details.notFound')}</Alert>}
      {log && detail && (
        <Stack spacing={2.5} divider={<Divider flexItem />}>
          <Stack spacing={1.25}>
            <InfoRow
              label={t('mailPreference.analytics.details.what')}
              value={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <span>{categoryLabel(log.category)}</span>
                  <ActionChip enabled={log.enabled} label={actionLabel(t, log.enabled)} />
                </Stack>
              }
            />
            <InfoRow label={t('mailPreference.analytics.details.who')} value={[log.user_name, contactOf(log)].filter(Boolean).join(' · ')} />
            <InfoRow label={t('mailPreference.analytics.details.when')} value={when(log)} />
            <InfoRow label={t('mailPreference.analytics.details.where')} value={sourceLabel(t, log.source, log.source_detail)} />
            <InfoRow label={t('mailPreference.analytics.details.how')} value={triggerLabel(t, log.trigger)} />
            <InfoRow label={t('mailPreference.analytics.details.why')} value={reasonLabel(t, log)} />
            {log.wording && <InfoRow label={t('mailPreference.analytics.details.wording')} value={log.wording} />}
            {message && <InfoRow label={t('mailPreference.analytics.details.message')} value={message} />}
          </Stack>
          <Section title={t('mailPreference.analytics.details.receivesNow')}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {detail.preference.categories.map((item) => (
                <Chip
                  key={item.category}
                  size="small"
                  variant={item.enabled ? 'filled' : 'outlined'}
                  color={item.enabled ? 'success' : 'default'}
                  label={`${categoryLabel(item.category)} · ${receivesLabel(t, item.enabled)}`}
                />
              ))}
            </Stack>
          </Section>
          <Section title={t('mailPreference.analytics.details.history')}>
            <List dense disablePadding>
              {detail.history.map((row) => (
                <ListItem key={row.id} disableGutters sx={{ display: 'block' }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {categoryLabel(row.category)}
                    </Typography>
                    <ActionChip enabled={row.enabled} label={actionLabel(t, row.enabled)} />
                    {row.id === log.id && <Chip size="small" label={t('mailPreference.analytics.details.thisChange')} />}
                  </Stack>
                  <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
                    {[when(row), sourceLabel(t, row.source, row.source_detail), triggerLabel(t, row.trigger)].join(' · ')}
                  </Typography>
                </ListItem>
              ))}
            </List>
          </Section>
        </Stack>
      )}
    </DetailsDrawer>
  );
}
