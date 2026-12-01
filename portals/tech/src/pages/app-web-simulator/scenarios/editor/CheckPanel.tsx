import { Alert, AlertTitle, List, ListItem, ListItemText, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../../shared/labels';
import { ISSUE_KEY } from '../labels';
import type { CheckData } from '../queries';

type Level = 'ERROR' | 'WARNING';

interface IssuesProps {
  check: CheckData;
  level: Level;
  title: string;
}

function Issues({ check, level, title }: Readonly<IssuesProps>) {
  const { t } = useTranslation();
  // The whole scenario (step -1) first, then step by step.
  const issues = check.issues.filter((issue) => issue.level === level).sort((a, b) => a.step - b.step);
  if (issues.length === 0) return null;
  const where = (step: number) =>
    step < 0 ? t('simulatorStudio.check.wholeScenario') : t('simulatorStudio.check.atStep', { vars: { number: step + 1 } });
  return (
    <Alert severity={level === 'ERROR' ? 'error' : 'warning'}>
      <AlertTitle>{title}</AlertTitle>
      <List dense disablePadding>
        {issues.map((issue) => (
          <ListItem key={`${issue.step}-${issue.code}`} disableGutters disablePadding>
            <ListItemText primary={where(issue.step)} secondary={labelOf(ISSUE_KEY, issue.code, t)} />
          </ListItem>
        ))}
      </List>
    </Alert>
  );
}

/** What the server found wrong: what stops a run, then what is worth a look. */
export default function CheckPanel({ check }: Readonly<{ check: CheckData | null }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} role="status">
      {check?.ok && <Alert severity="success">{t('simulatorStudio.check.ok')}</Alert>}
      {check && <Issues check={check} level="ERROR" title={t('simulatorStudio.check.errors')} />}
      {check && <Issues check={check} level="WARNING" title={t('simulatorStudio.check.warnings')} />}
    </Stack>
  );
}
