import { useCallback, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { releaseBlockOf, usePayrollAccess } from '../payroll-access';
import type { PayrollLineRow, PayrollRunDetail } from '../queries';
import PayHeldDialog from './PayHeldDialog';
import PayrollLinesTable from './PayrollLinesTable';
import ReleaseDialog from './ReleaseDialog';
import RunActions from './RunActions';
import RunHeader from './RunHeader';
import RunHistory from './RunHistory';
import RunNotices from './RunNotices';
import RunSummaryCard from './RunSummaryCard';
import SendBackDialog from './SendBackDialog';

interface Props {
  run: PayrollRunDetail;
  payoutsConfigured: boolean;
  /** Re-read the run. */
  onChanged: () => void;
}

type OpenDialog = 'release' | 'sendBack' | null;

/**
 * One run, for Finance: what it pays, the release or send-back decision while
 * HR's approval stands, every salary's payout, and the history. After any
 * change the run, its salaries and its history are all read again, because a
 * single payout can complete the whole run.
 */
export default function PayrollRunView({ run, payoutsConfigured, onChanged }: Readonly<Props>) {
  const access = usePayrollAccess(run.approved_by_id);
  const linesRefetch = useRef<(() => void) | null>(null);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [heldLine, setHeldLine] = useState<PayrollLineRow | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  const refreshAll = useCallback(() => {
    onChanged();
    linesRefetch.current?.();
    setHistoryVersion((v) => v + 1);
  }, [onChanged]);
  const closeDialog = useCallback(() => setDialog(null), []);
  const decided = useCallback(() => {
    setDialog(null);
    setHeldLine(null);
    refreshAll();
  }, [refreshAll]);

  // The decisions exist only while HR's approval stands; a re-read that finds
  // the run moved on (sent back, released elsewhere) takes their dialogs away.
  const approved = run.status === 'APPROVED';

  return (
    <Box>
      <RunHeader run={run} />
      <RunNotices payoutsConfigured={payoutsConfigured} isApprover={access.isApprover} />
      {approved ? (
        <RunActions
          block={releaseBlockOf(access, payoutsConfigured)}
          canSendBack={access.canWrite}
          onRelease={() => setDialog('release')}
          onSendBack={() => setDialog('sendBack')}
        />
      ) : null}
      <RunSummaryCard run={run} />
      <PayrollLinesTable
        runId={run.id}
        runStatus={run.status}
        canAct={access.canWrite}
        payoutsConfigured={payoutsConfigured}
        isApprover={access.isApprover}
        refetchRef={linesRefetch}
        onPayHeld={setHeldLine}
        onChanged={refreshAll}
      />
      <RunHistory key={historyVersion} runId={run.id} />
      {approved && dialog === 'release' ? <ReleaseDialog run={run} onClose={closeDialog} onDone={decided} onStale={refreshAll} /> : null}
      {approved && dialog === 'sendBack' ? <SendBackDialog run={run} onClose={closeDialog} onDone={decided} onStale={refreshAll} /> : null}
      {heldLine ? (
        <PayHeldDialog line={heldLine} run={run} onClose={() => setHeldLine(null)} onDone={decided} onStale={refreshAll} />
      ) : null}
    </Box>
  );
}
