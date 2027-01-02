import type { ReactNode } from 'react';
import VerifiedIcon from '@mui/icons-material/VerifiedRounded';
import { useTranslation } from '../../i18n/useTranslation';
import SettingsRow from './SettingsRow';

export interface AccountInfoRowProps {
  icon: ReactNode;
  label: string;
  value: string;
  verified?: boolean;
  onClick?: () => void;
}

/** One of your details, opening the editor. Native twin. */
export default function AccountInfoRow({
  icon,
  label,
  value,
  verified = false,
  onClick,
}: Readonly<AccountInfoRowProps>) {
  const { t } = useTranslation();
  return (
    <SettingsRow
      testId={`account-info-row-${label}`}
      icon={icon}
      title={label}
      subtitle={value}
      onClick={onClick}
      noChevron={verified}
      right={
        verified ? (
          <VerifiedIcon fontSize="small" sx={{ color: 'text.secondary' }} titleAccess={t('mweb.account.verified')} />
        ) : null
      }
    />
  );
}
