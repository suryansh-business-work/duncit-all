import { Alert, AlertTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

/** What a page that reads the HR record says before HR has added the employee (the query answered null). */
export default function NoHrRecord({ body, testId }: Readonly<{ body: string; testId: string }>) {
  const { t } = useTranslation();
  return (
    <Alert severity="info" data-testid={testId}>
      <AlertTitle>{t('hrEmployee.self.noRecordTitle')}</AlertTitle>
      {body}
    </Alert>
  );
}
