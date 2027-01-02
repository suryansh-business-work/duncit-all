import { List, ListItemButton, ListItemIcon, ListItemText, Paper } from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import BadgeIcon from '@mui/icons-material/Badge';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import EmailIcon from '@mui/icons-material/Email';
import ErrorIcon from '@mui/icons-material/Error';
import FingerprintIcon from '@mui/icons-material/Fingerprint';
import HomeIcon from '@mui/icons-material/Home';
import PhoneIcon from '@mui/icons-material/Phone';
import ScheduleIcon from '@mui/icons-material/Schedule';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import { isVerificationSettled, STATUS_META, VERIFICATION_LABEL_KEYS } from '../labels';
import { bankSummary } from '../kyc.form';
import type { Verification, VerificationType } from '../types';
import { useTranslation } from './i18n';

const TYPE_ICON: Record<VerificationType, typeof BadgeIcon> = {
  IDENTITY: BadgeIcon,
  ADDRESS: HomeIcon,
  EMAIL: EmailIcon,
  PHONE: PhoneIcon,
  WHATSAPP: WhatsAppIcon,
  AADHAAR: FingerprintIcon,
  PAN: CreditCardIcon,
  BANK_ACCOUNT: AccountBalanceIcon,
};

/** The mark at a row's end: where the check stands, or the way in. */
function StateMark({ status }: Readonly<{ status: Verification['status'] }>) {
  if (isVerificationSettled(status)) return <CheckCircleIcon color="success" aria-hidden />;
  if (status === 'PENDING') return <ScheduleIcon color="warning" aria-hidden />;
  if (status === 'REJECTED') return <ErrorIcon color="error" aria-hidden />;
  return <ChevronRightIcon color="action" aria-hidden />;
}

interface Props {
  items: readonly Verification[];
  onSelect: (type: VerificationType) => void;
  surfaceSx?: Readonly<Record<string, string>>;
}

/** Every check as one summary row, each opening its own page. */
export default function VerificationRows({ items, onSelect, surfaceSx }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden', ...surfaceSx }}>
      <List disablePadding data-testid="verification-rows">
        {items.map((item, index) => {
          const Icon = TYPE_ICON[item.type];
          const held = item.type === 'BANK_ACCOUNT' ? bankSummary(item) : null;
          return (
            <ListItemButton
              key={item.type}
              divider={index < items.length - 1}
              onClick={() => onSelect(item.type)}
              data-testid={`verification-row-${item.type}`}
            >
              <ListItemIcon sx={{ color: 'primary.main' }}>
                <Icon aria-hidden />
              </ListItemIcon>
              <ListItemText
                primary={t(VERIFICATION_LABEL_KEYS[item.type])}
                secondary={[t(STATUS_META[item.status].labelKey), held].filter(Boolean).join(' · ')}
              />
              <StateMark status={item.status} />
            </ListItemButton>
          );
        })}
      </List>
    </Paper>
  );
}
