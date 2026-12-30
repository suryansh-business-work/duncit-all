import type { ReactNode } from 'react';
import { useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import PhoneIphoneRoundedIcon from '@mui/icons-material/PhoneIphoneRounded';
import { readContactIdentifier } from '@duncit/forms/schemas';
import CountryCodeField from '../../forms/components/CountryCodeField';
import { useTranslation } from '../../i18n/useTranslation';
import JoinedField from './JoinedField';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  dialName: Path<T>;
  disabled?: boolean;
  end?: ReactNode;
  errorText?: string | null;
  describedBy?: string;
  /** The mark while nothing is typed: a letter where a name row already has the person. */
  emptyIcon?: 'person' | 'mail';
}

/**
 * The one "mobile number or email" box. What has been typed decides what it
 * is: a number grows a dial-code picker in front of it.
 */
export default function IdentifierField<T extends FieldValues>({
  control,
  name,
  dialName,
  disabled,
  end,
  errorText,
  describedBy,
  emptyIcon = 'person',
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const value = String(useWatch({ control, name }));
  const dial = String(useWatch({ control, name: dialName }));
  const { kind } = readContactIdentifier(value, dial);
  const isPhone = kind === 'PHONE';
  // Neither yet: the same neutral mark native draws.
  let icon = emptyIcon === 'mail' ? <MailOutlineRoundedIcon /> : <PersonOutlineRoundedIcon />;
  if (kind === 'EMAIL') icon = <MailOutlineRoundedIcon />;
  else if (isPhone) icon = <PhoneIphoneRoundedIcon />;

  return (
    <JoinedField
      control={control}
      name={name}
      label={t('mweb.quickAuth.identifierLabel')}
      icon={icon}
      autoComplete="username"
      disabled={disabled}
      errorText={errorText}
      describedBy={describedBy}
      end={end}
      start={
        isPhone ? (
          <CountryCodeField
            inline
            control={control}
            name={dialName}
            label={t('mweb.common.code')}
            testId={dialName}
            disabled={disabled}
          />
        ) : undefined
      }
    />
  );
}
