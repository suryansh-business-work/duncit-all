import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box } from '@mui/material';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { VERIFY_LOGS, type ChainReport } from './queries';

/** Recomputes the chain of the security logs, and says whether every line still adds up. */
export default function VerifyLogs() {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorLogs');
  const [verify] = useMutation(VERIFY_LOGS);
  const [report, setReport] = useState<ChainReport | null>(null);

  const onVerify = async () => {
    setReport(null);
    const answer = await run('verifyLogs', async () => (await verify()).data?.verifySimulatorLogs);
    setReport(answer ?? null);
  };

  const textOf = ({ ok, checked, first_seq, last_seq, broken_at }: ChainReport): string => {
    if (!ok) return t('simulatorAdmin.logs.verifyBroken', { vars: { line: broken_at, checked } });
    return checked === 0 ? t('simulatorAdmin.logs.verifyEmpty') : t('simulatorAdmin.logs.verifyOk', { vars: { checked, first: first_seq, last: last_seq } });
  };

  return (
    <SectionCard
      title={t('simulatorAdmin.logs.verifyTitle')}
      subtitle={t('simulatorAdmin.logs.verifySubtitle')}
      action={
        <DuncitButton size="small" variant="outlined" startIcon={<VerifiedUserIcon />} loading={busy} onClick={onVerify}>
          {t('simulatorAdmin.logs.verify')}
        </DuncitButton>
      }
    >
      <Box role="status">{report && <Alert severity={report.ok ? 'success' : 'error'}>{textOf(report)}</Alert>}</Box>
    </SectionCard>
  );
}
