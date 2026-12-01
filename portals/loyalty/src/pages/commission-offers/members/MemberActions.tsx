import { IconButton, Stack, Tooltip } from '@mui/material';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import SendIcon from '@mui/icons-material/Send';
import { useTranslation } from '@duncit/app-settings';
import type { OfferMember } from '../queries';

interface Props {
  row: OfferMember;
  /** Only a published campaign has messages to send again. */
  canResend: boolean;
  onRemove: (member: OfferMember) => void;
  onResend: (member: OfferMember) => void;
}

const needsResend = (row: OfferMember) =>
  [row.email_state, row.whatsapp_state, row.in_app_state].some((state) => state === 'FAILED' || state === 'PENDING');

/** What can be done with one member: send what did not reach them, or take them off. */
export default function MemberActions({ row, canResend, onRemove, onResend }: Readonly<Props>) {
  const { t } = useTranslation();
  if (row.status !== 'ACTIVE') return null;
  return (
    <Stack direction="row" spacing={0.5}>
      {canResend && needsResend(row) && (
        <Tooltip title={t('loyalty.commissionOffers.resendCta')}>
          <IconButton size="small" onClick={() => onResend(row)} aria-label={t('loyalty.commissionOffers.resendTo', { vars: { name: row.name } })}>
            <SendIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title={t('loyalty.commissionOffers.removeCta')}>
        <IconButton size="small" onClick={() => onRemove(row)} aria-label={t('loyalty.commissionOffers.removeNamed', { vars: { name: row.name } })}>
          <PersonRemoveIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
