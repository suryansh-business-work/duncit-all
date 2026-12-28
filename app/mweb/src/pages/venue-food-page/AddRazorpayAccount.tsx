import { useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import ConnectionDialog from '../brand-integrations-page/ConnectionDialog';
import type { PartnerIntegration } from '../brand-integrations-page/queries';
import { useBrandIntegrations } from '../brand-integrations-page/useBrandIntegrations';

interface Props {
  /** Picks the account just saved in the venue's food ordering. */
  select: (connectionId: string) => void;
}

/**
 * "Add a Razorpay account" beside the food account picker — the dialog the
 * Integrations page uses. An account that failed its connection check cannot
 * take orders, so it is left for the owner to fix rather than picked.
 */
export default function AddRazorpayAccount({ select }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { save, saving } = useBrandIntegrations();

  const pickSaved = (saved: PartnerIntegration) => {
    if (saved.status.connected) select(saved.id);
  };

  return (
    <>
      <DuncitButton
        variant="outlined"
        startIcon={<AddIcon />}
        onClick={() => setOpen(true)}
        sx={{ flexShrink: 0 }}
        data-testid="venue-food-add-razorpay"
      >
        {t('venueFoodOwner.menu.addAccount')}
      </DuncitButton>
      {open && (
        <ConnectionDialog
          provider="RAZORPAY"
          connection={null}
          saving={saving}
          onSave={(values) => save('RAZORPAY', null, values, pickSaved)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
