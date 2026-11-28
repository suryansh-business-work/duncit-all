import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { HR_PAYROLL_ISSUE_KEYS, hrIssueColor, type HrPayrollIssue } from '@duncit/utils';

interface Props {
  issues: readonly HrPayrollIssue[];
  /** Shows "On hold" after the issues: a held salary no longer blocks approval. */
  held?: boolean;
}

/** A salary's issues — red for the ones that block approval unless held, amber for the rest — and its hold. */
export default function IssueChips({ issues, held }: Readonly<Props>) {
  const { t } = useTranslation();
  if (issues.length === 0 && !held) return null;
  return (
    <Stack direction="row" component="span" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {issues.map((issue) => (
        <Chip key={issue} size="small" color={hrIssueColor(issue)} label={t(HR_PAYROLL_ISSUE_KEYS[issue])} />
      ))}
      {held && <Chip size="small" variant="outlined" color="warning" label={t('hrOps.payroll.line.onHold')} />}
    </Stack>
  );
}
