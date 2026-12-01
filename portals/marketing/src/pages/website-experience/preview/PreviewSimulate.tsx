import { useState } from 'react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { SIMULATIONS, type Simulation } from './bridge';
import type { PreviewControls } from './usePreviewControls';

interface Props {
  names: Readonly<Record<string, string>>;
  disabled: boolean;
  send: PreviewControls['send'];
}

const SIMULATION_LABEL: Readonly<Record<Simulation, string>> = {
  TRIGGER: 'marketing.websiteExperience.simulate.trigger',
  SCROLL: 'marketing.websiteExperience.simulate.scroll',
  EXIT_INTENT: 'marketing.websiteExperience.simulate.exitIntent',
  DISMISS: 'marketing.websiteExperience.simulate.dismiss',
  COUNTDOWN_END: 'marketing.websiteExperience.simulate.countdownEnd',
  RESET: 'marketing.websiteExperience.simulate.reset',
};

/** Makes a moment happen on the page, for everything on it or for one component. */
export default function PreviewSimulate({ names, disabled, send }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState('');
  // One that was taken out of the record is no longer asked about.
  const component_id = Object.hasOwn(names, picked) ? picked : '';

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }} role="group" aria-label={t('marketing.websiteExperience.simulate.title')}>
      <TextField select size="small" label={t('marketing.websiteExperience.simulate.component')} value={component_id} onChange={(event) => setPicked(event.target.value)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ minWidth: 180 }}>
        <MenuItem value="">{t('marketing.websiteExperience.simulate.all')}</MenuItem>
        {Object.entries(names).map(([id, name]) => (
          <MenuItem key={id} value={id}>
            {name}
          </MenuItem>
        ))}
      </TextField>
      {SIMULATIONS.map((event) => (
        <DuncitButton key={event} size="small" variant="outlined" disabled={disabled} onClick={() => send({ type: 'simulate', event, ...(component_id && { component_id }) })}>
          {t(SIMULATION_LABEL[event])}
        </DuncitButton>
      ))}
    </Stack>
  );
}
