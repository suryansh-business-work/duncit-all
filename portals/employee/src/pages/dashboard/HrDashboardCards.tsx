import { Box } from '@mui/material';
import LatestPayslipCard from './LatestPayslipCard';
import LeaveSummaryCard from './LeaveSummaryCard';
import NextDateCard from './NextDateCard';
import TargetStatusCard from './TargetStatusCard';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' } };

/** The Employee dashboard's own row: target, payslip, leave and the next date worth knowing. Each card reads on its own. */
export default function HrDashboardCards() {
  return (
    <Box sx={grid} data-testid="employee-dashboard-cards">
      <TargetStatusCard />
      <LatestPayslipCard />
      <LeaveSummaryCard />
      <NextDateCard />
    </Box>
  );
}
