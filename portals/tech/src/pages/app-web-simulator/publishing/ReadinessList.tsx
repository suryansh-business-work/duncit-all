import { List, ListItem, ListItemIcon, ListItemText } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../shared/labels';
import { READINESS_KEY } from './labels';
import type { Readiness } from './queries';

/** Everything that must be true before anybody outside sees the video. */
export default function ReadinessList({ readiness }: Readonly<{ readiness: Readiness }>) {
  const { t } = useTranslation();
  const subtitle = readiness.ready ? t('simulatorStudio.publish.ready') : t('simulatorStudio.publish.notReady');
  return (
    <SectionCard title={t('simulatorStudio.publish.readiness')} subtitle={subtitle}>
      <List dense disablePadding>
        {readiness.checks.map((check) => (
          <ListItem key={check.key} disableGutters>
            <ListItemIcon sx={{ minWidth: 32 }}>
              {check.ok ? (
                <CheckCircleIcon color="success" titleAccess={t('simulatorStudio.publish.checkDone')} />
              ) : (
                <RadioButtonUncheckedIcon color="disabled" titleAccess={t('simulatorStudio.publish.checkMissing')} />
              )}
            </ListItemIcon>
            <ListItemText primary={labelOf(READINESS_KEY, check.key, t)} />
          </ListItem>
        ))}
      </List>
    </SectionCard>
  );
}
