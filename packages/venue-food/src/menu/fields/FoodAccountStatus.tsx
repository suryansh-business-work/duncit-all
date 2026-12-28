import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  linked: boolean;
  idPrefix: string;
}

/**
 * Whether the owner has linked a Razorpay account, read-only. The account is
 * the owner's own connection: the Venues console, which cannot pick it, only
 * says whether there is one — and its save never names the account, so the
 * link is left alone.
 */
export default function FoodAccountStatus({ linked, idPrefix }: Readonly<Props>) {
  const { t } = useTranslation();

  return (
    <Alert severity={linked ? 'success' : 'info'} data-testid={`${idPrefix}-food-account-status`}>
      {linked ? t('venueFoodOwner.menu.accountLinked') : t('venueFoodOwner.menu.accountMissing')}
    </Alert>
  );
}
