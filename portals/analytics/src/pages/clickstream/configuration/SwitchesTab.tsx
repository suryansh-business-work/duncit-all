import { useMemo, useState } from 'react';
import { Chip, Dialog, DialogTitle, FormControlLabel, FormHelperText, List, ListItem, Stack, Switch, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { TOGGLE_CLICKSTREAM_FEATURE, type ClickstreamConfig, type ClickstreamSwitch } from './queries';
import { ToggleForm, toToggleInput, type ToggleValues } from './toggle-form';
import { useConfigChange } from './useConfigChange';
import EmergencyCard from './EmergencyCard';
import { switchAbout, switchName } from './switch-names';

/** The switch groups, in the order they read, with their words. Written out for the localization gate. */
export const GROUPS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'PLATFORM', label: 'analytics.clickstream.switches.groupPlatform' },
  { key: 'COLLECTION', label: 'analytics.clickstream.switches.groupCollection' },
  { key: 'SESSION', label: 'analytics.clickstream.switches.groupSession' },
  { key: 'INTELLIGENCE', label: 'analytics.clickstream.switches.groupIntelligence' },
  { key: 'OPERATIONS', label: 'analytics.clickstream.switches.groupOperations' },
];

/** Switches by group, every group present even when the server adds a new one. */
export function groupSwitches(switches: readonly ClickstreamSwitch[]) {
  const known = GROUPS.map((group) => ({ ...group, switches: switches.filter((one) => one.group === group.key) }));
  const others = switches.filter((one) => !GROUPS.some((group) => group.key === one.group));
  return others.length > 0 ? [...known, { key: 'OTHER', label: 'analytics.clickstream.switches.groupOther', switches: others }] : known;
}

interface Props {
  config: ClickstreamConfig;
  canManage: boolean;
}

/** Global Tracking Switches: every collection and processing switch, each change with a reason and an optional end. */
export default function SwitchesTab({ config, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<{ key: string; enabled: boolean } | null>(null);
  const toggle = useConfigChange(TOGGLE_CLICKSTREAM_FEATURE, 'toggleClickstreamFeature');
  const groups = useMemo(() => groupSwitches(config.switches), [config.switches]);
  const submit = async (values: ToggleValues) => {
    if (!pending) return;
    if (await toggle.run({ input: toToggleInput(pending.key, pending.enabled, values) })) setPending(null);
  };
  return (
    <Stack spacing={2} data-testid="clickstream-switches">
      <EmergencyCard config={config} canManage={canManage} />
      {groups
        .filter((group) => group.switches.length > 0)
        .map((group) => (
          <SectionCard key={group.key} title={t(group.label)}>
            <List dense aria-label={t(group.label)}>
              {group.switches.map((one) => (
                <ListItem key={one.key} divider disableGutters sx={{ flexWrap: 'wrap', gap: 1 }}>
                  <Stack sx={{ flex: 1, minWidth: 220 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={one.enabled}
                          disabled={!canManage || config.killed}
                          onChange={(event) => setPending({ key: one.key, enabled: event.target.checked })}
                          slotProps={{ input: { 'aria-describedby': `clickstream-switch-${one.key}-about` } }}
                          data-testid={`clickstream-switch-${one.key}`}
                        />
                      }
                      label={
                        <Stack component="span">
                          <Typography component="span" variant="body2">{switchName(t, one.key)}</Typography>
                          <Typography component="span" variant="caption" color="text.secondary">{one.key}</Typography>
                        </Stack>
                      }
                    />
                    <FormHelperText id={`clickstream-switch-${one.key}-about`} sx={{ mx: 0 }}>{switchAbout(t, one.key)}</FormHelperText>
                  </Stack>
                  {one.sensitive && <Chip size="small" color="warning" variant="outlined" label={t('analytics.clickstream.switches.sensitive')} />}
                  {one.collection && <Chip size="small" variant="outlined" label={t('analytics.clickstream.switches.collection')} />}
                  <Tooltip title={t('analytics.clickstream.switches.sourceHint')}>
                    <Chip size="small" label={t('analytics.clickstream.switches.source', { vars: { source: one.source } })} />
                  </Tooltip>
                </ListItem>
              ))}
            </List>
          </SectionCard>
        ))}
      <Dialog open={pending !== null} onClose={() => setPending(null)} fullWidth maxWidth="sm" aria-labelledby="clickstream-toggle-title">
        {pending && (
          <>
            <DialogTitle id="clickstream-toggle-title">
              {t(pending.enabled ? 'analytics.clickstream.switches.turnOn' : 'analytics.clickstream.switches.turnOff', { vars: { key: switchName(t, pending.key) } })}
            </DialogTitle>
            <ToggleForm description={t('analytics.clickstream.switches.changeBody')} busy={toggle.busy} onCancel={() => setPending(null)} onSubmit={submit} />
          </>
        )}
      </Dialog>
    </Stack>
  );
}
