import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { Card, CardContent, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { OPENWA_SETTINGS_LIMITS as L, type OpenWaSettingsValues } from '@duncit/forms/schemas';
import { roleLabel, type OpenWaSettingsInputValues } from './openwa-settings.types';

type SettingsControl = Control<OpenWaSettingsInputValues, unknown, OpenWaSettingsValues>;

export function Section({ title, hint, children }: Readonly<{ title: string; hint?: string; children: ReactNode }>) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {hint ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            {hint}
          </Typography>
        ) : null}
        <Grid container spacing={2} sx={{ mt: hint ? 0 : 2 }}>
          {children}
        </Grid>
      </CardContent>
    </Card>
  );
}

const THIRD = { xs: 12, md: 4 } as const;
const HALF = { xs: 12, md: 6 } as const;
const range = ({ min, max }: { min: number; max: number }) => ({ htmlInput: { min, max, inputMode: 'numeric' as const } });

/** Who may read, write and destroy: Super Admin only, from the seats the server allows. */
export function RolesSection({ control, roles, editable }: Readonly<{ control: SettingsControl; roles: readonly string[]; editable: boolean }>) {
  const { t } = useTranslation();
  const options = roles.map((role) => ({ value: role, label: roleLabel(role, t) }));
  const hint = editable ? t('openwa.settings.rolesHint') : t('openwa.settings.rolesLocked');
  return (
    <Section title={t('openwa.settings.roles')} hint={hint}>
      <Grid size={THIRD}><RhfSelect control={control} name="read_roles" multiple disabled={!editable} label={t('openwa.settings.readRoles')} options={options} /></Grid>
      <Grid size={THIRD}><RhfSelect control={control} name="write_roles" multiple disabled={!editable} label={t('openwa.settings.writeRoles')} options={options} /></Grid>
      <Grid size={THIRD}><RhfSelect control={control} name="destructive_roles" multiple disabled={!editable} label={t('openwa.settings.destructiveRoles')} options={options} /></Grid>
    </Section>
  );
}

/** What is switched off, who and what is out of reach, and which groups may be written to. */
export function ScopeSection({ control }: Readonly<{ control: SettingsControl }>) {
  const { t } = useTranslation();
  const lines = t('openwa.settings.linesHint', { vars: { max: L.listMax } });
  return (
    <Section title={t('openwa.settings.scope')}>
      <Grid size={HALF}><RhfTextField control={control} name="disabled_capabilities" multiline minRows={4} label={t('openwa.settings.disabledCapabilities')} hint={t('openwa.settings.disabledHint')} /></Grid>
      <Grid size={HALF}><RhfTextField control={control} name="blocked_accounts" multiline minRows={4} label={t('openwa.settings.blockedAccounts')} hint={lines} /></Grid>
      <Grid size={HALF}><RhfTextField control={control} name="blocked_chats" multiline minRows={4} label={t('openwa.settings.blockedChats')} hint={t('openwa.settings.chatsHint')} /></Grid>
      <Grid size={HALF}><RhfTextField control={control} name="allowed_write_chats" multiline minRows={4} label={t('openwa.settings.allowedChats')} hint={t('openwa.settings.chatsHint')} /></Grid>
      <Grid size={12}><RhfSwitch control={control} name="group_writes_need_allowlist" label={t('openwa.settings.groupAllowlist')} hint={t('openwa.settings.groupAllowlistHint')} /></Grid>
    </Section>
  );
}

/** How fast writes may go, and how long events and audit rows are kept. */
export function PaceSection({ control }: Readonly<{ control: SettingsControl }>) {
  const { t } = useTranslation();
  return (
    <Section title={t('openwa.settings.pace')}>
      <Grid size={THIRD}><RhfTextField control={control} name="writes_per_minute" type="number" required label={t('openwa.settings.writesPerMinute')} hint={t('openwa.settings.writesPerMinuteHint')} slotProps={range(L.writesPerMinute)} /></Grid>
      <Grid size={THIRD}><RhfTextField control={control} name="writes_per_hour" type="number" required label={t('openwa.settings.writesPerHour')} hint={t('openwa.settings.writesPerHourHint')} slotProps={range(L.writesPerHour)} /></Grid>
      <Grid size={THIRD}><RhfTextField control={control} name="sends_per_day_per_account" type="number" required label={t('openwa.settings.sendsPerDay')} hint={t('openwa.settings.sendsPerDayHint')} slotProps={range(L.sendsPerDay)} /></Grid>
      <Grid size={THIRD}><RhfTextField control={control} name="event_retention_days" type="number" required label={t('openwa.settings.eventRetention')} hint={t('openwa.settings.eventRetentionHint')} slotProps={range(L.eventRetentionDays)} /></Grid>
      <Grid size={THIRD}><RhfTextField control={control} name="audit_retention_days" type="number" required label={t('openwa.settings.auditRetention')} hint={t('openwa.settings.auditRetentionHint')} slotProps={range(L.auditRetentionDays)} /></Grid>
      <Grid size={12}><RhfSwitch control={control} name="events_enabled" label={t('openwa.settings.eventsEnabled')} hint={t('openwa.settings.eventsHint')} /></Grid>
    </Section>
  );
}
