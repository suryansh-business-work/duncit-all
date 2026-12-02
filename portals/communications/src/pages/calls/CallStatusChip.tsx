import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { crmCallStatusView, crmToCallStatus } from '@duncit/utils';

/** A call's status in the CRM's own words and colour (shared with the CRM call window). */
export default function CallStatusChip({ status }: Readonly<{ status: string }>) {
  const { t } = useTranslation();
  const view = crmCallStatusView(crmToCallStatus(status));
  return <Chip size="small" color={view.tone} label={t(view.labelKey)} />;
}
