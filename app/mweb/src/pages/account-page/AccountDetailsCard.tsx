import EmailIcon from '@mui/icons-material/EmailOutlined';
import PhoneIcon from '@mui/icons-material/PhoneOutlined';
import LocationOnIcon from '@mui/icons-material/LocationOnOutlined';
import CakeIcon from '@mui/icons-material/CakeOutlined';
import AccountInfoRow from './AccountInfoRow';
import SettingsGroup from './SettingsGroup';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  me: any;
  /** Every detail is changed in the editor. */
  onEdit: () => void;
}

/** Contact, location and birthday as one grouped list. Native twin: the "Your
 * details" group on AccountScreen. */
export default function AccountDetailsCard({ me, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const phone = me.phone_number ? `${me.phone_extension || ''} ${me.phone_number}`.trim() : '—';

  return (
    <SettingsGroup testId="account-details-card" title={t('mweb.account.groupDetails')}>
      <AccountInfoRow
        icon={<EmailIcon />}
        label={t('mweb.common.email')}
        value={me.email || '—'}
        verified={Boolean(me.is_email_verified)}
        onClick={onEdit}
      />
      <AccountInfoRow icon={<PhoneIcon />} label={t('mweb.common.phone')} value={phone} onClick={onEdit} />
      <AccountInfoRow
        icon={<LocationOnIcon />}
        label={t('mweb.common.location')}
        value={[me.city, me.state, me.country].filter(Boolean).join(' · ') || '—'}
        onClick={onEdit}
      />
      <AccountInfoRow
        icon={<CakeIcon />}
        label={t('mweb.common.dateOfBirth')}
        value={me.dob ? formatDate(me.dob) : '—'}
        onClick={onEdit}
      />
    </SettingsGroup>
  );
}
