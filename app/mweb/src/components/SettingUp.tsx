import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import { CircularProgress, List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The moment between "account made" and the first screen of it: what is done,
 * what is happening, what is next.
 */
export default function SettingUp() {
  const { t } = useTranslation();
  return (
    <Stack data-testid="setting-up" spacing={1} role="status" aria-busy="true">
      <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>
        {t('mweb.quickAuth.settingUpTitle')}
      </Typography>
      <List disablePadding>
        <ListItem disableGutters>
          <ListItemIcon>
            <CheckCircleRoundedIcon color="success" />
          </ListItemIcon>
          <ListItemText primary={t('mweb.quickAuth.settingUpAccount')} />
        </ListItem>
        <ListItem disableGutters>
          <ListItemIcon>
            <CircularProgress size={22} aria-label={t('mweb.a11y.loading')} />
          </ListItemIcon>
          <ListItemText primary={t('mweb.quickAuth.settingUpPods')} />
        </ListItem>
        <ListItem disableGutters sx={{ color: 'text.secondary' }}>
          <ListItemIcon>
            <RadioButtonUncheckedRoundedIcon />
          </ListItemIcon>
          <ListItemText primary={t('mweb.quickAuth.settingUpReady')} />
        </ListItem>
      </List>
    </Stack>
  );
}
