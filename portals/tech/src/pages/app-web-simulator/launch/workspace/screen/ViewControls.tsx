import { FormControlLabel, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { ZOOM_KEY } from './labels';

export interface View {
  zoom: string;
  framed: boolean;
  safeArea: boolean;
}

interface Props {
  view: View;
  onChange: (view: View) => void;
}

/** How the picture is shown here. Nothing of it reaches the session or a recording. */
export default function ViewControls({ view, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={2} useFlexGap role="group" aria-label={t('simulator.view.group')} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <TextField select size="small" label={t('simulator.view.zoom')} value={view.zoom} onChange={(event) => onChange({ ...view, zoom: event.target.value })} sx={{ minWidth: 150 }}>
        {optionsOf(ZOOM_KEY, t).map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel control={<Switch checked={view.framed} onChange={(event) => onChange({ ...view, framed: event.target.checked })} />} label={t('simulator.view.frame')} />
      <FormControlLabel control={<Switch checked={view.safeArea} onChange={(event) => onChange({ ...view, safeArea: event.target.checked })} />} label={t('simulator.view.safeArea')} />
    </Stack>
  );
}
