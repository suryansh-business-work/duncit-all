import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import type { WebsiteExperienceSafeguardsInput, WebsiteExperienceSettings } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { EXPERIENCE_SETTINGS, SET_EXPERIENCE_SWITCH, UPDATE_EXPERIENCE_SAFEGUARDS, type SettingsData } from '../queries';
import type { ExperienceSystem } from '../system';
import FormDialog from './FormDialog';
import SafeguardsForm from './safeguards-form';
import SwitchForm, { type SwitchFormValues } from './switch-form';

interface Props {
  system: ExperienceSystem;
  /** May press the switch, and change how often visitors are interrupted. */
  canSwitch: boolean;
}

interface DialogProps {
  system: ExperienceSystem;
  settings: WebsiteExperienceSettings;
  onClose: () => void;
}

const isOn = (settings: WebsiteExperienceSettings, system: ExperienceSystem): boolean => (system.kind === 'CAMPAIGN' ? settings.campaigns : settings.occasions).enabled;

/** Settings have no id to be stored under, so they are read again after a change. */
const READ_AGAIN = { refetchQueries: [EXPERIENCE_SETTINGS], awaitRefetchQueries: true };

function SwitchDialog({ system, settings, onClose }: Readonly<DialogProps>) {
  const { t } = useTranslation();
  const [set, { loading, error }] = useMutation(SET_EXPERIENCE_SWITCH, READ_AGAIN);
  const turnsOn = !isOn(settings, system);
  const submit = async ({ reason }: SwitchFormValues) => {
    const result = await set({ variables: { kind: system.kind, enabled: turnsOn, reason: reason.trim() } }).catch(() => null);
    if (!result) return;
    notifySuccess(t(turnsOn ? 'marketing.websiteExperience.safety.turnedOn' : 'marketing.websiteExperience.safety.turnedOff'));
    onClose();
  };
  return (
    <FormDialog title={t(turnsOn ? 'marketing.websiteExperience.safety.onTitle' : 'marketing.websiteExperience.safety.offTitle')} onClose={onClose}>
      <SwitchForm turnsOn={turnsOn} busy={loading} errorMessage={error ? parseApiError(error) : null} onSubmit={submit} onCancel={onClose} />
    </FormDialog>
  );
}

function SafeguardsDialog({ settings, onClose }: Readonly<Omit<DialogProps, 'system'>>) {
  const { t } = useTranslation();
  const [update, { loading, error }] = useMutation(UPDATE_EXPERIENCE_SAFEGUARDS, READ_AGAIN);
  const submit = async (input: WebsiteExperienceSafeguardsInput) => {
    const result = await update({ variables: { input } }).catch(() => null);
    if (!result) return;
    notifySuccess(t('marketing.websiteExperience.safety.safeguardsSaved'));
    onClose();
  };
  return (
    <FormDialog title={t('marketing.websiteExperience.safety.safeguards')} onClose={onClose}>
      <SafeguardsForm settings={settings} busy={loading} errorMessage={error ? parseApiError(error) : null} onSubmit={submit} onCancel={onClose} />
    </FormDialog>
  );
}

/** The emergency switch of one system, and how often visitors may be interrupted on every website. */
export default function SafetyCard({ system, canSwitch }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [open, setOpen] = useState<'switch' | 'safeguards' | null>(null);
  const { data, error } = useQuery<SettingsData>(EXPERIENCE_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const settings = data?.websiteExperienceSettings;
  const close = () => setOpen(null);

  if (error && !settings) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!settings) return <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1 }} data-testid="safety-loading" />;
  const on = isOn(settings, system);
  const { reason, changed_by, changed_at } = system.kind === 'CAMPAIGN' ? settings.campaigns : settings.occasions;
  const vars = { cooldown: String(settings.cooldown_seconds), max: String(settings.max_intrusive) };

  return (
    <SectionCard
      title={t('marketing.websiteExperience.safety.title')}
      action={
        canSwitch && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <DuncitButton size="small" startIcon={<ShieldOutlinedIcon />} onClick={() => setOpen('safeguards')}>
              {t('marketing.websiteExperience.safety.safeguards')}
            </DuncitButton>
            <DuncitButton size="small" variant="outlined" color={on ? 'error' : 'primary'} startIcon={<PowerSettingsNewIcon />} onClick={() => setOpen('switch')}>
              {t(on ? 'marketing.websiteExperience.safety.turnOff' : 'marketing.websiteExperience.safety.turnOn')}
            </DuncitButton>
          </Stack>
        )
      }
    >
      <Stack spacing={1}>
        <Alert severity={on ? 'success' : 'error'} data-testid="emergency-switch">
          {t(on ? 'marketing.websiteExperience.safety.isOn' : 'marketing.websiteExperience.safety.isOff')}
          {!on && reason && <Typography variant="body2">{t('marketing.websiteExperience.safety.because', { vars: { reason, who: changed_by, when: formatDateTime(changed_at) } })}</Typography>}
        </Alert>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.websiteExperience.safety.limits', { vars })}
        </Typography>
      </Stack>
      {open === 'switch' && <SwitchDialog system={system} settings={settings} onClose={close} />}
      {open === 'safeguards' && <SafeguardsDialog settings={settings} onClose={close} />}
    </SectionCard>
  );
}
