import { Card, CardContent, FormControlLabel, FormHelperText, Switch, Typography } from '@mui/material';
import { useColorMode, useTranslation } from '@duncit/shell';

export default function AppearanceSection() {
  const { mode, toggle } = useColorMode();
  const { t } = useTranslation();
  return (
    <Card>
      <CardContent>
        <Typography variant="subtitle1" gutterBottom>
          Appearance
        </Typography>
        <FormControlLabel
          control={<Switch checked={mode === 'dark'} onChange={toggle} slotProps={{ input: { 'data-testid': 'settings-appearance-switch', 'aria-describedby': 'settings-appearance-hint' } as Record<string, string> }} />}
          label={mode === 'dark' ? 'Dark mode' : 'Light mode'}
          data-testid="settings-appearance"
        />
        <FormHelperText id="settings-appearance-hint">{t('admin.settings.appearanceHint')}</FormHelperText>
      </CardContent>
    </Card>
  );
}
