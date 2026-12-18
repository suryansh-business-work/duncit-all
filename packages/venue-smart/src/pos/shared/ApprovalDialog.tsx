import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { ApprovalForm, type ApprovalValues } from '../forms/approval';
import { POS_STAFF } from '../pos.documents';
import type { PosWrite } from './usePosWrite';
import { useVenueSmartCopy } from './copy';
import LoadState from './LoadState';
import { useReread } from '../../common/host';
import PosDialog from './PosDialog';

interface Props {
  venueId: string;
  approval: PosWrite['approval'];
}

/**
 * The manager's PIN step, shown whenever the server asks for one (a register
 * with manager approval on; the owner's own calls never need it). Only active
 * managers with a PIN that is not locked are offered.
 */
export default function ApprovalDialog({ venueId, approval }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { data, loading, error, refetch } = useQuery(POS_STAFF, { variables: { venue_id: venueId }, skip: !approval.open });
  const managers = (data?.venueStaffMembers ?? []).filter((staff) => staff.role === 'MANAGER' && staff.active && staff.pin_set && !staff.pin_locked_until);
  const submit = (values: ApprovalValues) => approval.onApprove({ staff_id: values.staff_id, pin: values.pin });
  return (
    <PosDialog open={approval.open} title={t('venueSmartWebPos.approval.title')} onClose={approval.onCancel} testId="approval-dialog">
      <LoadState loading={loading && !data} error={data ? null : error} onRetry={reread(refetch, 'approval.staff')} testId="approval-staff">
        {managers.length === 0 ? (
          <Alert severity="warning">{t('venueSmartWebPos.approval.noManagers')}</Alert>
        ) : (
          <ApprovalForm managers={managers} error={approval.error} onSubmit={submit} onCancel={approval.onCancel} />
        )}
      </LoadState>
    </PosDialog>
  );
}
