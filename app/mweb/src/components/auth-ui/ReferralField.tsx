import type { Control, FieldValues, Path } from 'react-hook-form';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import { Link } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import JoinedCard from './JoinedCard';
import JoinedField from './JoinedField';

/** The optional referral code is a link until somebody has one to give. */
export function ReferralLink({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { t } = useTranslation();

  return (
    <Link
      component="button"
      type="button"
      onClick={onOpen}
      data-testid="signup-have-referral"
      variant="body2"
      sx={{ display: 'inline-flex', alignItems: 'center', alignSelf: 'center', gap: 0.75, minHeight: 32 }}
    >
      <CardGiftcardRoundedIcon aria-hidden fontSize="small" />
      {t('mweb.quickAuth.haveReferral')}
    </Link>
  );
}

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  error?: string;
}

/** The box itself, once asked for. */
export default function ReferralField<T extends FieldValues>({ control, name, error }: Readonly<Props<T>>) {
  const { t } = useTranslation();

  return (
    <JoinedCard
      messages={[
        { id: 'referralCode-error', text: error, tone: 'error' },
        { id: 'referralCode-hint', text: error ? null : t('mweb.signup.referralHint'), tone: 'hint' },
      ]}
    >
      <JoinedField
        control={control}
        name={name}
        label={t('mweb.signup.referralLabel')}
        icon={<CardGiftcardRoundedIcon />}
        autoComplete="off"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the box the person just asked for (WCAG 2.4.3)
        autoFocus
        describedBy={error ? 'referralCode-error' : 'referralCode-hint'}
      />
    </JoinedCard>
  );
}
